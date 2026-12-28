import { ar, COUNTS, digits, getSura, plain, SURAS } from './data.ts'
import { JUZ, LAST } from './pages.ts'
interface Row { s: number; v: number; k: string; k2: string; text: string }
const tight = (x: string): string => x.replace(/ /g, ''), loose = (x: string): string => tight(x).replace(/ا/g, '')
let index: Promise<Row[]> | null = null
async function build(): Promise<Row[]> {
  const x: Row[] = []
  for (let s = 1; s <= 114; s++) {
    (await getSura(s)).forEach((ws, i) => { const text = ws.map(w => w.text).join(' '); x.push({ s, v: i + 1, k: tight(plain(text)), k2: tight(plain(text, '')), text }) })
    if (s % 4 === 0) await new Promise(r => setTimeout(r))
  }
  return x
}
export async function search(k: string, max = 60): Promise<{ rows: { s: number; v: number; text: string }[]; more: boolean }> {
  index ??= build().catch(e => { index = null; throw e })
  const all = await index, q = tight(k); let rows = all.filter(r => r.k.includes(q) || r.k2.includes(q))
  if (!rows.length && loose(k).length > 2) { const l = loose(k); rows = all.filter(r => loose(r.k).includes(l)) }
  return { rows: rows.slice(0, max), more: rows.length > max }
}
export function normRoot(q: string): string {
  const x = q.replace(/^جذر\s+/, '').replace(/[\u064b-\u065f\u0670\u06d6-\u06edـ\s]/g, '').replace(/[ٱأإآ]/g, 'ا').replace(/[ىی]/g, 'ي')
  return x === 'هات' ? x : x.replace(/ا/g, 'أ')
}
export const formatRoot = (root: string): string => [...(root === 'هات' ? root : root.replace(/ا/g, 'أ'))].join(' ')
export async function searchRoot(q: string, max = 80): Promise<{ root: string; total: number; more: boolean; rows: { s: number; v: number; w: number; word: string; text: string }[] }> {
  const target = normRoot(q), rows: { s: number; v: number; w: number; word: string; text: string }[] = []
  let total = 0
  if (target.length < 2) return { root: target, total: 0, more: false, rows }
  for (let s = 1; s <= 114; s++) {
    const sura = await getSura(s)
    for (let vi = 0; vi < sura.length; vi++) {
      const ws = sura[vi]
      const wi = ws.findIndex(w => w.segs.some(g => g.root && normRoot(g.root) === target))
      if (wi >= 0) {
        total++
        if (rows.length < max) rows.push({ s, v: vi + 1, w: wi + 1, word: ws[wi].text, text: ws.map(w => w.text).join(' ') })
      }
    }
    if (s % 4 === 0) await new Promise(r => setTimeout(r))
  }
  return { root: target, total, more: total > max, rows }
}
/** يقسّم نص الآية إلى أجزاء مطابقة للبحث وغير مطابقة مع الحفاظ على التشكيل والرسم العثماني */
export function highlightParts(text: string, query: string): { text: string; hit: boolean }[] {
  const q = tight(plain(query))
  if (q.length < 2) return [{ text, hit: false }]
  const words = text.split(' ').filter(Boolean)
  const ranges: [number, number][] = []
  let norm = ''
  for (const w of words) {
    const nw = tight(plain(w))
    ranges.push([norm.length, norm.length + nw.length])
    norm += nw
  }
  const hitWord = new Array<boolean>(words.length).fill(false)
  let qUse = q, hay = norm, rUse = ranges
  if (!hay.includes(qUse)) {
    const q2 = tight(plain(query, '')), r2: [number, number][] = []
    let n2 = ''
    for (const w of words) { const nw = tight(plain(w, '')); r2.push([n2.length, n2.length + nw.length]); n2 += nw }
    if (n2.includes(q2)) { qUse = q2; hay = n2; rUse = r2 }
    else {
      const ql = loose(q), rl: [number, number][] = []
      let nl = ''
      for (const w of words) { const nw = loose(plain(w)); rl.push([nl.length, nl.length + nw.length]); nl += nw }
      if (ql.length > 2 && nl.includes(ql)) { qUse = ql; hay = nl; rUse = rl }
      else return [{ text, hit: false }]
    }
  }
  let from = 0
  while (from <= hay.length - qUse.length) {
    const at = hay.indexOf(qUse, from); if (at < 0) break
    const end = at + qUse.length
    rUse.forEach(([a, b], i) => { if (b > at && a < end) hitWord[i] = true })
    from = at + qUse.length
  }
  const out: { text: string; hit: boolean }[] = []
  words.forEach((w, i) => {
    const hit = hitWord[i], prev = out.at(-1)
    if (prev && prev.hit === hit) prev.text += ' ' + w
    else out.push({ text: (prev ? ' ' : '') + w, hit })
  })
  return out
}
const NAMES = SURAS.map(n => plain(n)), bare = (x: string): string => x.replace(/^ال/, '')
/** «البقرة ٢٥٥» أو «2:255» أو «صفحة ٥٠» أو «جزء ٣٠»: مكان في المصحف بلا بحث في النص */
export function findRef(q: string): { to: string; label: string } | null {
  const nums = (q.match(/[\d٠-٩]+/g) ?? []).map(digits), words = plain(q.replace(/[\d٠-٩:/]+/g, ' ')).replace(/ +/g, ' ').trim(), n = nums.at(-1) ?? 0
  const verse = (s: number, v: number): { to: string; label: string } | null => (s >= 1 && s <= 114 && v >= 1 && v <= COUNTS[s - 1] ? { to: `a-${s}-${v}`, label: `سورة ${SURAS[s - 1]}، الآية ${ar(v)}` } : null)
  if (!nums.length) return null
  if (nums.length === 2 && !words) return verse(nums[0], nums[1])
  if (nums.length !== 1) return null
  if (/^(ال)?صفحه$|^ص$/.test(words)) return n >= 1 && n <= LAST ? { to: `page-${n}`, label: `الصفحة ${ar(n)}` } : null
  if (/^(ال)?جزء?$/.test(words)) return n >= 1 && n <= 30 ? { to: `page-${JUZ[n - 1]}`, label: `الجزء ${ar(n)}` } : null
  const name = words.replace(/^سوره /, '').replace(/ (ال)?ايه$/, ''); if (!name) return null
  const i = NAMES.findIndex(x => x === name || bare(x) === bare(name)); return verse(i >= 0 ? i + 1 : NAMES.findIndex(x => bare(x).startsWith(bare(name))) + 1, n)
}
