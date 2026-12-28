import { getSura, type Seg, type Sura, type Word } from './data.ts'
import { fixed, roleCase, roleText, SIGNS, VSIGN } from './irab.ts'
import { lessonsFor, matches } from './lessons.ts'
import { build, lessonFind, particleNorm, pickInScope, roleName, strip, type Kind, type ScopeFilter } from './quiz.ts'
import { shuffle } from './ui.ts'
/** امتحان الإعراب: المستخدم يعرب الكلمة بنفسه جزءًا جزءًا، والتطبيق يصحّح كل جزء وحده */
export type Slot = 'type' | 'role' | 'job' | 'tense' | 'state' | 'sign'
export const LABEL: Record<Slot, string> = { type: 'نوع الكلمة', role: 'موقعها', job: 'عمل الحرف', tense: 'نوع الفعل', state: 'حالتها', sign: 'العلامة' }
/** الخانات تتبع النوع الذي اختاره المستخدم، فلا تكشف له الجواب */
export const slotsFor = (type?: string): Slot[] => (type === 'اسم' ? ['type', 'role', 'state', 'sign'] : type === 'فعل' ? ['type', 'tense', 'state', 'sign'] : type === 'حرف' ? ['type', 'job'] : ['type'])
const INNA = 'إنّ وأخواتها', KANA = 'كان وأخواتها'
const ROLES = ['مبتدأ', 'خبر المبتدأ', 'فاعل', 'نائب فاعل', 'مفعول به', `اسم ${INNA}`, `خبر ${INNA}`, `اسم ${KANA}`, `خبر ${KANA}`, 'اسم مجرور', 'مضاف إليه', 'نعت', 'معطوف', 'بدل', 'توكيد', 'حال', 'تمييز', 'مفعول مطلق', 'مفعول لأجله']
const MOVES = ['الضمة الظاهرة', 'الضمة المقدرة', 'الفتحة الظاهرة', 'الفتحة المقدرة', 'الكسرة الظاهرة', 'الكسرة المقدرة']
export function choices(slot: Slot, a: Partial<Record<Slot, string>>): string[] {
  if (slot === 'type') return ['اسم', 'فعل', 'حرف']
  if (slot === 'role') return ROLES
  if (slot === 'job') return ['حرف جر', 'حرف عطف', 'حرف نفي', 'حرف نصب', 'حرف جزم', 'حرف شرط']
  if (slot === 'tense') return ['ماضٍ', 'مضارع', 'أمر']
  if (slot === 'state') return a.type === 'فعل' ? ['مرفوع', 'منصوب', 'مجزوم', 'مبني'] : ['مرفوع', 'منصوب', 'مجرور']
  if (a.type !== 'فعل') return [...MOVES, 'الواو', 'الألف', 'الياء']
  return a.state === 'مبني' ? ['الضم', 'الفتح', 'السكون', 'حذف النون', 'حذف حرف العلة'] : [...MOVES.slice(0, 4), 'السكون', 'ثبوت النون', 'حذف النون', 'حذف حرف العلة']
}
/** مواقع تختلف فيها كتب الإعراب في كثير من الآيات. من اختار واحدًا مكان الآخر لا نخطّئه ولا نحسب الجزء */
const NEAR = [['نعت', 'بدل', 'توكيد'], ['حال', 'تمييز', 'مفعول مطلق', 'مفعول لأجله']]
const NOUN_SIGN: Record<string, string> = { rd: MOVES[0], rmq: MOVES[1], rmn: MOVES[1], nf: MOVES[2], jf: MOVES[2], nmq: MOVES[3], jk: MOVES[4], nk: MOVES[4], jmq: MOVES[5], jmn: MOVES[5], ralif: 'الألف', n5: 'الألف', rwaw: 'الواو', r5: 'الواو', nya: 'الياء', jya: 'الياء', nya2: 'الياء', jya2: 'الياء', j5: 'الياء' }
const VERB_SIGN: Record<string, string> = { pf: 'الفتح', pf0: 'الفتح', pfm: 'الفتح', pd: 'الضم', ps: 'السكون', rd: MOVES[0], rmq: MOVES[1], rth: MOVES[1], nf: MOVES[2], nmq: MOVES[3], zs: 'السكون', zi: 'السكون', zh: 'حذف حرف العلة', '5r': 'ثبوت النون', '5n': 'حذف النون', '5z': 'حذف النون', ms: 'السكون', mi: 'السكون', mill: 'حذف حرف العلة', mh: 'حذف النون' }
const RULE: Record<string, string> = { r: 'مرفوع', n: 'منصوب', j: 'مجرور' }
export interface Part { slot: Slot; right: string; why: string; lesson: string }
export interface Item { near: string[]; key: string; s: number; v: number; w: number; i: number; words: Word[]; text: string; whole: string; focus: string; parts: Part[]; full: string }
function role(g: Seg): string {
  const m = /^(اسم|خبر) (.+)$/.exec(g.rel)
  if (!g.khabar && m) return /^(إن|أن|كأن|لكن|ليت|لعل)$/.test(m[2]) ? `${m[1]} ${INNA}` : /^(كان|ليس|أصبح|ظل|أمسى|بات|صار|زال|برح)$/.test(m[2]) ? `${m[1]} ${KANA}` : ''
  const r = roleName(g)
  return ROLES.includes(r) ? r : ''
}
/** يبني سؤالًا من مقطع، أو لا شيء إن كان إعرابه غير مؤكد في المصدر أو يحتمل أكثر من وجه لا نستطيع حصره */
export function item(sura: Sura, s: number, v: number, w: number, i: number): Item | null {
  const words = sura[v - 1], word = words[w - 1], raw = word.segs[i]
  if (raw.warn) return null
  const g = fixed(raw, `${s}:${v}:${w}:${i}`), prev = word.segs[i - 1], text = strip((prev?.pos === 'DET' ? prev.t : '') + g.t), les = lessonsFor(g).map(l => l.id)
  const base = { near: [] as string[], key: `${s}:${v}:${w}:${i}`, s, v, w, i, words, text, whole: strip(word.text), focus: g.t }
  // عند تعدد الخبر أو المفعول قد يُعرب الثاني حالًا أو نعتًا، فنسأل عن الوحيد فقط
  const alone = (rel: string): boolean => words.every((x, wi) => x.segs.every((y, yi) => (wi === w - 1 && yi === i) || y.rel !== rel || y.ref !== g.ref))
  if (/^(N|PN|ADJ)$/.test(g.pos)) {
    const r = role(g), sign = NOUN_SIGN[g.sign], need = g.khabar ? 'r' : roleCase(g.rel)
    if (!r || !sign || !g.kase || (need && need !== g.kase) || g.khabar === 'x') return null
    if (!g.khabar && (g.ref === '-' || !g.refText || (/^(خبر|مفعول به)/.test(g.rel) && !alone(g.rel)))) return null
    const follows = /^(صفة|معطوف|بدل|توكيد)$/.test(g.rel)
    if (follows) {
      // التابع يأخذ حالة متبوعه. إن اختلفا في المصدر فللكلمة وجه آخر، ولا نسأل عنها
      const at = g.ref.split(':'), of = sura[+at[0] - 1]?.[+at[1] - 1]?.segs.filter(y => y.pos !== 'DET' && y.t.includes(g.refText.replace(/^(ٱل|ل)ۡ?/, '').slice(-3))) ?? []
      // البدل والتوكيد يختلفان كثيرًا بين الكتب، فنسأل عن الواضح منهما: ما بعد اسم الإشارة، وألفاظ التوكيد
      if (g.rel === 'بدل' && !of.some(y => y.pos === 'DEM')) return null
      if (g.rel === 'توكيد' && !/^(أَجْمَع|كُلّ|نَفْس|جَمِيع)/.test(g.lemma)) return null
      if (g.kase === 'r' && of.some(y => y.pos === 'DEM' && y.khabar)) base.near.push('خبر المبتدأ')
      const cases = of.map(y => y.kase || (y.khabar ? 'r' : roleCase(y.rel)))
      if (!cases.includes(g.kase)) return null
      // نعت الخبر قد يُعرب خبرًا ثانيًا، ونعت الحال حالًا ثانية
      // المعطوف على مقسم به يصح أن تكون واوه واو قسم، فيكون اسمًا مجرورًا
      const oath = sura[+at[0] - 1][+at[1] - 1].segs[0]
      if (g.rel === 'معطوف' && g.kase === 'j' && oath.pos === 'P' && /^[وت]/.test(oath.t)) base.near.push('اسم مجرور')
      if (g.rel !== 'معطوف') base.near.push(...of.map(role).filter(x => /^(خبر|حال)/.test(x)))
    }
    // الخبر المعرفة أو العلم قد يُعرب بدلًا أو مبتدأ ثانيًا، كما في «هو الله» و«ذلك الكتاب»، فنسأل عن الخبر النكرة أو المضاف
    if (!g.khabar && g.rel === 'خبر' && (g.pos === 'PN' || prev?.pos === 'DET')) return null
    // المبتدأ النكرة بلا إضافة تختلف فيه كتب الإعراب كثيرًا
    if (g.khabar && g.pos !== 'PN' && prev?.pos !== 'DET' && !words.some(x => x.segs.some(y => y.rel === 'مضاف إليه' && y.ref === `${v}:${w}`))) return null
    const st = RULE[g.kase], full = g.khabar ? 'مبتدأ' : roleText(g.rel, g), signLesson = les.find(x => /^(muthanna|jms|jmsf|asma5|mamnu|muqaddar)$/.test(x)) ?? 'asliya'
    return { ...base, full: `${full}، ${st} وعلامة ${{ r: 'رفعه', n: 'نصبه', j: 'جره' }[g.kase]} ${SIGNS[g.sign]}`, parts: [
      { slot: 'type', right: 'اسم', why: 'تدل على شيء أو معنى بلا زمن.', lesson: 'alamat' },
      { slot: 'role', right: r, why: `${full}.`, lesson: les[0] ?? 'khutuwat' },
      { slot: 'state', right: st, why: follows ? `يتبع «${g.refText}» في إعرابه، وهو هنا ${st}.` : `${r} يكون ${st}ًا.`.replace('ًاا', 'ًا'), lesson: les[0] ?? 'muarab' },
      { slot: 'sign', right: sign, why: `العلامة هنا ${SIGNS[g.sign]}.`, lesson: signLesson }] }
  }
  if (g.pos === 'V' && !g.pass && g.tense) {
    const sign = VERB_SIGN[g.sign], free = word.segs.slice(0, i).every(x => x.pos === 'DET')
    // حذف النون بعد الواو والفاء يحتمل النصب والجزم معًا
    if (!sign || (/^5[nz]$/.test(g.sign) && (!free || g.rel === 'معطوف'))) return null
    if (g.tense === 'i' && !/^(rd|rmq|rth|nf|nmq|zs|zi|zh|5r|5n|5z)$/.test(g.sign)) return null
    const st = g.tense === 'i' ? { '': 'مرفوع', n: 'منصوب', z: 'مجزوم' }[g.mood] : 'مبني', name = { p: 'ماضٍ', i: 'مضارع', m: 'أمر' }[g.tense]
    return { ...base, full: `فعل ${name} ${VSIGN[g.sign]}`, parts: [
      { slot: 'type', right: 'فعل', why: 'تدل على حدث مرتبط بزمن.', lesson: 'alamat' },
      { slot: 'tense', right: name, why: { p: 'يدل على حدث مضى.', i: 'يبدأ بحرف من حروف المضارعة، ويدل على الحال أو المستقبل.', m: 'يُطلب به حصول الفعل.' }[g.tense], lesson: les[0] ?? 'madi' },
      { slot: 'state', right: st, why: { 'مبني': 'الماضي والأمر مبنيان دائمًا.', 'مرفوع': 'المضارع مرفوع ما لم يسبقه ناصب أو جازم.', 'منصوب': 'المضارع هنا منصوب بناصب.', 'مجزوم': 'المضارع هنا مجزوم.' }[st] ?? '', lesson: st === 'مبني' ? 'muarab' : les[0] ?? 'mudari' },
      { slot: 'sign', right: sign, why: `فعل ${name} ${VSIGN[g.sign]}.`, lesson: les.find(x => x === 'afal5') ?? les[0] ?? 'asliya' }] }
  }
  const harf = (job: string, full: string, why: string, lessonId: string): Item => ({ ...base, full, parts: [{ slot: 'type', right: 'حرف', why: 'لا يكتمل معناها إلا مع غيرها.', lesson: 'alamat' }, { slot: 'job', right: job, why, lesson: lessonId }] })
  const lem = particleNorm(g.lemma)
  if (g.pos === 'P') return harf('حرف جر', 'حرف جر، لا محل له من الإعراب', 'يجر الاسم الذي بعده.', 'jar')
  if (g.pos === 'CONJ') return harf('حرف عطف', 'حرف عطف، لا محل له من الإعراب', 'يُتبع ما بعده بما قبله في الإعراب.', 'atf')
  if (g.pos === 'NEG') {
    if (/^لم(ا)?$/.test(lem)) return harf('حرف جزم', 'حرف نفي وجزم وقلب، لا محل له من الإعراب', 'ينفي الفعل المضارع ويجزمه.', 'jazm')
    if (lem === 'لن') return harf('حرف نصب', 'حرف نفي ونصب واستقبال، لا محل له من الإعراب', 'ينفي الفعل المضارع وينصبه.', 'nasb')
    return harf('حرف نفي', 'حرف نفي، لا محل له من الإعراب', 'يدل على نفي المعنى بعده.', 'kalam')
  }
  if (g.pos === 'PRO') return harf('حرف جزم', 'حرف نهي وجزم، لا محل له من الإعراب', 'لا الناهية تجزم الفعل المضارع بعدها.', 'jazm')
  if (g.pos === 'IMPV') return harf('حرف جزم', 'لام الأمر، حرف جزم لا محل له من الإعراب', 'لام الأمر تجزم الفعل المضارع.', 'jazm')
  if (g.pos === 'COND' && /^(ان|لو|لولا|اما)$/.test(lem)) return harf('حرف شرط', 'حرف شرط، لا محل له من الإعراب', 'يربط فعل الشرط بجوابه.', 'shart')
  if (g.pos === 'SUB' && /^(ان|كي)$/.test(lem)) {
    const nextSeg = word.segs[i + 1] ?? words[w]?.segs.find(y => y.pos !== 'DET')
    if (lem === 'كي' || (nextSeg?.pos === 'V' && nextSeg.tense === 'i' && nextSeg.mood === 'n')) {
      return harf('حرف نصب', 'حرف مصدري ونصب، لا محل له من الإعراب', 'ينصب الفعل المضارع بعده.', 'nasb')
    }
  }
  return null
}
export type Verdict = 'right' | 'wrong' | 'near'
export interface Checked extends Part { mine: string; verdict: Verdict }
/** يصحّح كل جزء وحده. الموقع القريب الذي تختلف فيه الكتب لا يُحسب له ولا عليه */
export function check(x: Item, a: Partial<Record<Slot, string>>): Checked[] {
  return x.parts.map(p => {
    const mine = a.type === x.parts[0].right || p.slot === 'type' ? a[p.slot] ?? '' : ''
    const near = p.slot === 'role' && mine !== p.right && (x.near.includes(mine) || NEAR.some(n => n.includes(mine) && n.includes(p.right)))
    return { ...p, mine, verdict: mine === p.right ? 'right' : near ? 'near' : 'wrong' }
  })
}
/** العلامة من عشرة، بأنصاف. لا تصير عشرة ومعها خطأ */
export function mark(all: Checked[]): number {
  const counted = all.filter(p => p.verdict !== 'near'), ok = counted.filter(p => p.verdict === 'right').length
  if (!counted.length || ok === counted.length) return 10
  return Math.min(9.5, Math.round((ok / counted.length) * 20) / 2)
}
/** كلمات الامتحان: معظمها أسماء بمواقع مختلفة مع فعل وحرف أو أكثر */
export async function makeExam(scope: number, total = 5, filter?: ScopeFilter): Promise<Item[]> {
  const basePlan = ['اسم', 'اسم', 'اسم', 'فعل', shuffle(['اسم', 'فعل', 'حرف'])[0]]
  const plan = total <= 5 ? shuffle(basePlan).slice(0, total) : shuffle(Array.from({ length: total }, (_, i) => basePlan[i % basePlan.length]))
  const out: Item[] = [], used = new Set<string>(), verses = new Set<string>(), find = lessonFind(filter)
  if (find) {
    for (const s of shuffle(Array.from({ length: 114 }, (_, i) => i + 1))) {
      if (out.length >= total) break
      const sura = await getSura(s)
      for (const v of shuffle(Array.from({ length: sura.length }, (_, i) => i + 1))) {
        if (out.length >= total) break
        const words = sura[v - 1]; if (words.length < 3 || verses.has(`${s}:${v}`)) continue
        for (let wi = 0; wi < words.length; wi++) {
          const i = words[wi].segs.findIndex((g, idx) => matches(find, fixed(g, `${s}:${v}:${wi + 1}:${idx}`)))
          if (i < 0) continue
          const x = item(sura, s, v, wi + 1, i)
          if (x && !out.some(o => o.key === x.key)) { out.push(x); verses.add(`${s}:${v}`); break }
        }
      }
    }
    if (out.length >= Math.min(3, total)) return out
  }
  const limit = Math.max(6000, total * 1200)
  for (let n = 0; n < limit && out.length < total; n++) {
    const [s, v] = pickInScope(scope, filter), sura = await getSura(s), words = sura[v - 1], w = 1 + Math.floor(Math.random() * words.length), i = Math.floor(Math.random() * words[w - 1].segs.length)
    // بعد محاولات كثيرة في سورة قصيرة نقبل آية مكررة أو نوعًا آخر
    if ((words.length < 3 || verses.has(`${s}:${v}`)) && n < limit / 3) continue
    const x = item(sura, s, v, w, i)
    if (!x || out.some(o => o.key === x.key) || (n < (limit * 2) / 3 && x.parts[0].right !== plan[out.length])) continue
    const kind = x.parts[1].right
    if (n < limit / 3 && x.parts[0].right === 'اسم' && used.has(kind)) continue
    used.add(kind); verses.add(`${s}:${v}`); out.push(x)
  }
  return out
}
/** ما يدخل المراجعة من الأخطاء، بنفس مفاتيح أسئلة التمرين */
export function reviewKeys(sura: Sura, x: Item, parts: Checked[]): string[] {
  const kinds: Partial<Record<Slot, Kind>> = { type: 'kind', role: 'role', state: 'case', sign: 'sign' }
  return parts.filter(p => p.verdict === 'wrong').flatMap(p => { const k = kinds[p.slot]; return k && build(k, sura, x.s, x.v, x.w, x.i) ? [`${k}:${x.key}`] : [] })
}
