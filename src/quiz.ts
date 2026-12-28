import { COUNTS, getSura, plain, SURAS, type Seg, type Sura, type Word } from './data.ts'
import { CASE, fixed, roleText, roleCase, SIGNS, VSIGN } from './irab.ts'
import { lesson, lessonsFor, matches } from './lessons.ts'
import { all } from './db.ts'
import { shuffle } from './ui.ts'
export type Kind = 'kind' | 'case' | 'role' | 'sign' | 'order'
export interface ScopeFilter { mode: 'sura' | 'all' | 'juz' | 'lesson'; sura?: number; juz?: number; lesson?: string }
/** حدود الأجزاء الثلاثين في مصحف المدينة (حفص): [أول سورة، أول آية، آخر سورة، آخر آية] */
export const JUZ_BOUNDS: [number, number, number, number][] = [
  [1, 1, 2, 141], [2, 142, 2, 252], [2, 253, 3, 92], [3, 93, 4, 23], [4, 24, 4, 147],
  [4, 148, 5, 81], [5, 82, 6, 110], [6, 111, 7, 87], [7, 88, 8, 40], [8, 41, 9, 92],
  [9, 93, 11, 5], [11, 6, 12, 52], [12, 53, 14, 52], [15, 1, 16, 128], [17, 1, 18, 74],
  [18, 75, 20, 135], [21, 1, 22, 78], [23, 1, 25, 20], [25, 21, 27, 55], [27, 56, 29, 45],
  [29, 46, 33, 30], [33, 31, 36, 27], [36, 28, 39, 31], [39, 32, 41, 46], [41, 47, 45, 37],
  [46, 1, 51, 30], [51, 31, 57, 29], [58, 1, 66, 12], [67, 1, 77, 50], [78, 1, 114, 6],
]
export function pickInScope(scope: number, filter?: ScopeFilter): [number, number] {
  if (!filter || filter.mode === 'sura') {
    const s = (filter?.mode === 'sura' ? filter.sura : scope) || 78 + Math.floor(Math.random() * 37)
    return [s, 1 + Math.floor(Math.random() * COUNTS[s - 1])]
  }
  if (filter.mode === 'juz') {
    const [ss, sv, es, ev] = JUZ_BOUNDS[Math.min(Math.max((filter.juz ?? 30) - 1, 0), 29)]
    const s = ss + Math.floor(Math.random() * (es - ss + 1))
    const lo = s === ss ? sv : 1, hi = s === es ? ev : COUNTS[s - 1]
    return [s, lo + Math.floor(Math.random() * (hi - lo + 1))]
  }
  const s = 1 + Math.floor(Math.random() * 114)
  return [s, 1 + Math.floor(Math.random() * COUNTS[s - 1])]
}
export function lessonFind(filter?: ScopeFilter): string {
  if (filter?.mode !== 'lesson' || !filter.lesson) return ''
  const f = lesson(filter.lesson)?.find ?? ''
  return f && f !== 'any' ? f : ''
}
export const KINDS: { id: Kind; title: string; about: string }[] = [
  { id: 'kind', title: 'نوع الكلمة', about: 'اسم أو فعل أو حرف' },
  { id: 'case', title: 'الحالة', about: 'مرفوع أو منصوب أو مجرور أو مجزوم' },
  { id: 'role', title: 'الموقع', about: 'فاعل، مفعول به، خبر، وغيرها' },
  { id: 'sign', title: 'العلامة', about: 'الضمة أو الواو أو الألف أو غيرها' },
  { id: 'order', title: 'رتّب الإعراب', about: 'ركّب جملة الإعراب من قطعها' },
]
export interface Ctx { s: number; v: number; w: number; words: Word[] }
export interface Question { key: string; type: 'choice' | 'order' | 'self'; text: string; focus?: string; ctx?: Ctx; options: string[]; right: number; order?: string[]; why: string; lesson?: string }
const NOUN = /^(N|PN|ADJ|PRON|DEM|REL|T|LOC|IMPN)$/, HARF = /^(P|CONJ|REM|NEG|EMPH|SUB|RES|CERT|VOC|RSLT|PRO|PRP|CIRC|SUP|PREV|FUT|RET|EXP|CAUS|IMPV|EXL|AMD|INT|ANS|EXH|SUR|AVR|EQ|COM|INC|ACC)$/
const ROLES = ['فاعل', 'نائب فاعل', 'خبر المبتدأ', 'مفعول به', 'مضاف إليه', 'اسم مجرور', 'نعت', 'حال', 'اسم إن', 'خبر إن', 'اسم كان', 'خبر كان', 'معطوف', 'مفعول مطلق', 'تمييز', 'مبتدأ']
const NAME: Record<string, string> = { 'خبر': 'خبر المبتدأ', 'مجرور': 'اسم مجرور', 'صفة': 'نعت', 'المفعول لأجله': 'مفعول لأجله', 'بيان': 'عطف بيان' }
export const roleName = (s: Seg): string => (s.khabar ? 'مبتدأ' : NAME[s.rel] ?? s.rel)
export const strip = (t: string): string => t.replace(/[\u06d6-\u06dc\u06de\u06e9]/g, '')
export const particleNorm = (t: string): string => plain(t)
/** يبني سؤالًا من مقطع، أو لا شيء إن كان المقطع لا يصلح لهذا النوع أو إعرابه غير مؤكد */
export function build(kind: Kind, sura: Sura, s: number, v: number, w: number, i: number): Question | null {
  const words = sura[v - 1], word = words?.[w - 1], raw = word?.segs[i]
  if (!raw || raw.warn) return null
  const g = fixed(raw, `${s}:${v}:${w}:${i}`), t = `«${strip((word.segs[i - 1]?.pos === 'DET' ? word.segs[i - 1].t : '') + g.t)}»`
  const base = { key: `${kind}:${s}:${v}:${w}:${i}`, focus: g.t, ctx: { s, v, w, words }, lesson: lessonsFor(g)[0]?.id }
  const choice = (text: string, right: string, others: string[], why: string): Question => { const o = shuffle([right, ...shuffle([...new Set(others)].filter(x => x !== right)).slice(0, 3)]); return { ...base, type: 'choice', text, options: o, right: o.indexOf(right), why } }
  const noun = /^(N|PN|ADJ)$/.test(g.pos) && !!g.kase, dual = noun && !!SIGNS[g.sign]
  const role = noun && (g.khabar || roleCase(g.rel) || /^(صفة|معطوف|بدل|توكيد)$/.test(g.rel)) && !(g.rel === 'منادى') && !(g.rel === 'اسم لا')
  if (kind === 'kind') {
    if (word.segs.filter(x => x.pos !== 'DET').length !== 1) return null
    const right = g.pos === 'V' ? 'فعل' : NOUN.test(g.pos) ? 'اسم' : HARF.test(g.pos) ? 'حرف' : ''
    if (!right) return null
    const why = { 'فعل': 'تدل على حدث مرتبط بزمن.', 'اسم': 'تدل على معنى أو شيء بلا زمن.', 'حرف': 'لا يكتمل معناها إلا مع غيرها.' }[right]!
    return { ...base, lesson: 'kalam', type: 'choice', text: `ما نوع كلمة ${t}؟`, options: ['اسم', 'فعل', 'حرف'], right: ['اسم', 'فعل', 'حرف'].indexOf(right), why }
  }
  if (kind === 'case') {
    if (g.pos === 'V' && g.tense === 'i' && g.sign && !/^i/.test(g.sign)) { const o = ['مرفوع', 'منصوب', 'مجزوم']; return { ...base, type: 'choice', text: `ما حالة الفعل ${t}؟`, options: o, right: g.mood === 'n' ? 1 : g.mood === 'z' ? 2 : 0, why: `فعل مضارع ${VSIGN[g.sign]}.` } }
    if (!dual || !role) return null
    const o = ['مرفوع', 'منصوب', 'مجرور']
    return { ...base, type: 'choice', text: `ما حالة ${t}؟`, options: o, right: o.indexOf(CASE[g.kase as 'r']), why: `${g.khabar ? 'مبتدأ' : roleText(g.rel, g)}، وعلامته ${SIGNS[g.sign]}.` }
  }
  if (!role) return null
  if (kind === 'role') { const right = roleName(g); return choice(`ما موقع ${t} من الإعراب؟`, right, ROLES.filter(r => !(right === 'مبتدأ' && /اسم/.test(r))), `${g.khabar ? 'مبتدأ' : roleText(g.rel, g)}.`) }
  if (!dual) return null
  const of = { r: 'رفع', n: 'نصب', j: 'جر' }[g.kase as 'r']
  if (kind === 'sign') { const right = SIGNS[g.sign]; return choice(`ما علامة ${of} ${t}؟`, right, Object.entries(SIGNS).filter(([k]) => k[0] === g.kase).map(x => x[1]), `${roleName(g)} ${CASE[g.kase as 'r']}، وعلامته ${right}.`) }
  const parts = [roleName(g), CASE[g.kase as 'r'], `وعلامة ${of}ه`, SIGNS[g.sign]]
  return { ...base, type: 'order', text: `رتّب إعراب ${t}`, options: shuffle(parts), right: 0, order: parts, why: `${parts[0]}، ${parts.slice(1).join(' ')}.` }
}
export async function make(kinds: Kind[], scope: number, count: number, filter?: ScopeFilter): Promise<Question[]> {
  const out: Question[] = [], seen = new Set<string>(), find = lessonFind(filter)
  if (find) {
    const suras = shuffle(Array.from({ length: 114 }, (_, i) => i + 1))
    for (const s of suras) {
      if (out.length >= count) break
      const sura = await getSura(s), vs = shuffle(Array.from({ length: sura.length }, (_, i) => i + 1))
      let perSura = 0
      for (const v of vs) {
        if (out.length >= count || perSura >= 2) break
        const words = sura[v - 1]; if (words.length < 2) continue
        for (let wi = 0; wi < words.length; wi++) {
          const id = `${s}:${v}:${wi + 1}`; if (seen.has(id)) continue
          const i = words[wi].segs.findIndex((g, idx) => matches(find, fixed(g, `${id}:${idx}`)))
          if (i < 0) continue
          const order = kinds.map((_, k) => kinds[(out.length + k) % kinds.length])
          const x = order.map(k => build(k, sura, s, v, wi + 1, i)).find(Boolean)
          if (x) { seen.add(id); out.push(x); perSura++; break }
        }
      }
    }
    return out
  }
  for (let n = 0; n < count * 80 && out.length < count; n++) {
    const [s, v] = pickInScope(scope, filter), sura = await getSura(s), words = sura[v - 1]
    if (words.length < 2 && sura.length > 6) continue
    const w = 1 + Math.floor(Math.random() * words.length), i = Math.floor(Math.random() * words[w - 1].segs.length)
    const kind = kinds[out.length % kinds.length], id = `${s}:${v}:${w}`
    if (seen.has(id)) continue
    const x = build(kind, sura, s, v, w, i)
    if (x) { seen.add(id); out.push(x) }
  }
  return out
}
export function fromLesson(id: string): Question[] {
  return (lesson(id)?.questions ?? []).map((q, n) => ({ key: `lesson:${id}:${n}`, type: 'choice', text: q.text, options: q.options, right: q.right, why: q.why, lesson: id }))
}
export async function mine(): Promise<Question[]> {
  return (await all('examples')).flatMap(e => e.parts.flatMap((p, n): Question[] => (p.i ? [{ key: `mine:${e.id}:${n}`, type: 'self', text: `أعرب «${p.w}» في: ${e.text}`, options: [], right: 0, why: p.i }] : [])))
}
/** يعيد بناء السؤال من مفتاحه المحفوظ */
export async function fromKey(key: string): Promise<Question | null> {
  const [k, a, b, c, d] = key.split(':')
  if (k === 'lesson') return fromLesson(a)[+b] ?? null
  if (k === 'mine') return (await mine()).find(q => q.key === key) ?? null
  const s = +a; if (!SURAS[s - 1] || !KINDS.some(x => x.id === k)) return null
  return build(k as Kind, await getSura(s), s, +b, +c, +d)
}
