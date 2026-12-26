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
