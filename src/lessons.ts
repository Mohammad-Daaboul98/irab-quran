import raw from './lessons.txt?raw'
import { getSura, type Seg, type Word } from './data.ts'
import { fixed } from './irab.ts'
export interface Q { text: string; options: string[]; right: number; why: string }
export interface Lesson { id: string; group: string; title: string; find: string; intro: string; points: string[]; examples: { text: string; parts: [string, string][] }[]; questions: Q[]; notes: { s: number; v: number; text: string }[] }
export function parse(src: string): Lesson[] {
  const out: Lesson[] = []; let l: Lesson | undefined
  for (const line of src.split('\n')) {
    const body = line.slice(1).trim()
    if (line[0] === '#') { const [id, group, title, find] = body.split('|').map(x => x.trim()); out.push((l = { id, group, title, find, intro: '', points: [], examples: [], questions: [], notes: [] })); continue }
    if (!l || !body) continue
    if (line[0] === '>') l.intro += (l.intro ? ' ' : '') + body
    else if (line[0] === '-') l.points.push(body)
    else if (line[0] === '=') { const [text, rest = ''] = body.split('::'); l.examples.push({ text: text.trim(), parts: rest.split(';;').map(p => p.split('~').map(x => x.trim()) as [string, string]).filter(p => p[0]) }) }
    else if (line[0] === '?') { const [q, why = ''] = body.split('//'); const [text, ...o] = q.split('|').map(x => x.trim()); l.questions.push({ text, options: o.map(x => x.replace(/^\*/, '')), right: o.findIndex(x => x.startsWith('*')), why: why.trim() }) }
    else if (line[0] === '@') { const m = /^(\d+):(\d+)\s*(.*)$/.exec(body); if (m) l.notes.push({ s: +m[1], v: +m[2], text: m[3] }) }
  }
  return out
}
export const LESSONS = parse(raw)
export const lesson = (id: string): Lesson | undefined => LESSONS.find(l => l.id === id)

const SIGN: Record<string, RegExp> = { rd: /^(rd|nf|jk)$/, dual: /^(ralif|nya2|jya2)$/, jms: /^(rwaw|nya|jya)$/, nk: /^nk$/, '5': /^[rnj]5$/, jf: /^jf$/, mq: /^(rmq|nmq|jmq|rmn|jmn|cya)$/, '5v': /^5[rnz]$/ }
const LA = /^(صلة|جواب الشرط|تفسير)$/, MAHAL = /^(خبر.*|حال|صفة|مفعول به|مضاف إليه)$/
const clausal = (s: Seg): boolean => s.pos === 'V' || (s.khabar === '1' && !!s.rel)
/** هل يصلح المقطع مثالًا على مفتاح الدرس */
export function matches(find: string, s: Seg): boolean {
  if (s.warn) return false
  const [k, v] = find.split(':')
  if (k === 'sign') return (SIGN[v] ?? /^$/).test(s.sign) && (v === '5v' ? s.pos === 'V' : s.pos !== 'V')
  if (k === 'v') return s.pos === 'V' && !!s.sign && (v === 'p' || v === 'm' ? s.tense === v : s.tense === 'i' && (s.mood || 'r') === v[1])
  if (k === 'rel') return s.rel === v
  if (k === 'pos') return v === 'zarf' ? /^(T|LOC)$/.test(s.pos) && s.kase === 'n' : /^(PRON|DEM|REL)$/.test(s.pos) && !!s.rel
  if (k === 'clause') return clausal(s) && (v === 'mahal' ? MAHAL : LA).test(s.rel)
  return false
}
export interface Found { s: number; v: number; w: number; word: Word }
/** أمثلة من القرآن، من آخر المصحف لأن آياته أقصر */
export async function examples(find: string, max = 8, offset = 0): Promise<Found[]> {
  const out: Found[] = []
  let skipped = 0
  if (find === 'any') return out
  for (let s = 114; s >= 1 && out.length < max; s--) {
    const sura = await getSura(s); let here = 0
    for (let v = 0; v < sura.length && here < 2; v++) {
      if (sura[v].length > 22) continue
      const w = sura[v].findIndex((x, wi) => x.segs.some((g, i) => matches(find, fixed(g, `${s}:${v + 1}:${wi + 1}:${i}`))))
      if (w >= 0) {
        here++
        if (skipped < offset) { skipped++; continue }
        out.push({ s, v: v + 1, w: w + 1, word: sura[v][w] })
        if (out.length >= max) break
      }
    }
    if (s % 6 === 0) await new Promise(r => setTimeout(r))
  }
  return out
}
const REL: Record<string, string> = { 'فاعل': 'fail', 'نائب فاعل': 'naib', 'خبر': 'mubtada', 'مفعول به': 'mafbih', 'مفعول مطلق': 'mutlaq', 'المفعول لأجله': 'liajlih', 'حال': 'hal', 'تمييز': 'tamyiz', 'مستثنى': 'istithna', 'منادى': 'munada', 'مجرور': 'jar', 'مضاف إليه': 'idafa', 'صفة': 'naat', 'معطوف': 'atf', 'توكيد': 'tawkid', 'بدل': 'badal', 'بيان': 'badal', 'شرط': 'shart', 'جواب الشرط': 'shart' }
/** الدروس التي تشرح إعراب هذا المقطع */
export function lessonsFor(s: Seg): Lesson[] {
  const ids: string[] = []
  if (s.pos === 'V') ids.push(s.tense === 'p' ? 'madi' : s.tense === 'm' ? 'amr' : s.mood === 'n' ? 'nasb' : s.mood === 'z' ? 'jazm' : 'mudari')
  else if (s.khabar) ids.push('mubtada')
  else if (s.pos === 'P') ids.push('jar')
  else if (s.pos === 'COND') ids.push('shart')
  else if (s.pos === 'ACC') ids.push('inna')
  else {
    const m = /^(اسم|خبر) (.+)$/.exec(s.rel)
    if (m) ids.push(/^(إن|أن|كأن|لكن|ليت|لعل)$/.test(m[2]) ? 'inna' : m[2] === 'لا' ? 'lajins' : 'kana')
    else if (REL[s.rel]) ids.push(REL[s.rel])
    if (/^(T|LOC)$/.test(s.pos)) ids.unshift('zarf')
  }
  if (/^(PRON|DEM|REL)$/.test(s.pos)) ids.push('mabni')
  for (const [k, id] of [['dual', 'muthanna'], ['jms', 'jms'], ['nk', 'jmsf'], ['5', 'asma5'], ['jf', 'mamnu'], ['mq', 'muqaddar'], ['5v', 'afal5']]) if (matches(`sign:${k}`, { ...s, warn: 0 })) ids.push(id)
  return [...new Set(ids)].map(lesson).filter((x): x is Lesson => !!x)
}
