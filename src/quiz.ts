import { getSura, SURAS, type Seg, type Sura, type Word } from './data.ts'
import { CASE, fixed, roleText, roleCase, SIGNS, VSIGN } from './irab.ts'
import { lesson, lessonsFor } from './lessons.ts'
import { all } from './db.ts'
import { shuffle } from './ui.ts'
export type Kind = 'kind' | 'case' | 'role' | 'sign' | 'order'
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
export async function make(kinds: Kind[], scope: number, count: number): Promise<Question[]> {
  const out: Question[] = [], seen = new Set<string>()
  for (let n = 0; n < count * 60 && out.length < count; n++) {
    const s = scope || 78 + Math.floor(Math.random() * 37), sura = await getSura(s)
    const v = 1 + Math.floor(Math.random() * sura.length), words = sura[v - 1]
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
