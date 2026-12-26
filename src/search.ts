import { getSura, plain } from './data.ts'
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
