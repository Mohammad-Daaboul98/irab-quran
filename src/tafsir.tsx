import { useQuery } from '@tanstack/react-query'
import { gunzipSync, strFromU8 } from 'fflate'
import { ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { ar } from './data.ts'
import { cn } from './ui.ts'
/** التفسير الميسر كما نشرته QuranEnc، حرفًا بحرف. شرطها: لا تعديل، وذكر الناشر والمصدر ورقم الإصدار */
export const TAFSIR = { name: 'التفسير الميسر', by: 'مجمع الملك فهد لطباعة المصحف الشريف', from: 'QuranEnc.com', version: '1.0.1' }
/** [من آية، إلى آية، النص]. بعض الآيات يفسرها الكتاب معًا */
export type Passage = [number, number, string]
declare global { interface Window { __TAFSIR__?: string[] } }
let packed: Promise<string[]> | null = null
const load = (): Promise<string[]> => (packed ??= window.__TAFSIR__ ? Promise.resolve(window.__TAFSIR__) : fetch('./tafsir.json').then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<string[]> }).catch(e => { packed = null; throw e }))
export async function getTafsir(s: number): Promise<Passage[]> {
  const bin = atob((await load())[s - 1]), u = Uint8Array.from(bin, c => c.charCodeAt(0))
  return JSON.parse(strFromU8(gunzipSync(u))) as Passage[]
}
export const passageOf = (p: Passage[], v: number): Passage | undefined => p.find(x => v >= x[0] && v <= x[1])
export function Tafsir({ s, v }: { s: number; v: number }) {
  const { data, error, refetch } = useQuery({ queryKey: ['tafsir', s], queryFn: () => getTafsir(s) }), p = data && passageOf(data, v)
  if (error) return <p>لم يصل التفسير. <button type="button" className="underline" onClick={() => void refetch()}>حاول مرة ثانية</button></p>
  if (!p) return <p className="text-muted-foreground">يفتح التفسير…</p>
  return <>{p[1] > p[0] && <p className="mb-1.5 text-[.95rem] font-semibold text-gold">تفسير الآيات {ar(p[0])} إلى {ar(p[1])} معًا</p>}<p className="tafsir">{p[2]}</p><p className="mt-2 text-[.88rem] text-muted-foreground">{TAFSIR.name}، {TAFSIR.by}</p></>
}
/** يفتح التفسير تحت الآية، وضغطة ثانية تغلقه */
export function TafsirFold({ s, v }: { s: number; v: number }) {
  const [open, set] = useState(false), id = useId()
  return <><button type="button" aria-expanded={open} aria-controls={id} onClick={() => set(!open)} className="press -mx-1 mt-1 flex min-h-12 w-[calc(100%+.5rem)] items-center justify-between rounded-2xl px-3 text-start text-muted-foreground aria-expanded:font-semibold aria-expanded:text-foreground">تفسير الآية<ChevronDown aria-hidden className={cn('size-5 transition-transform', open && 'rotate-180')} /></button>
    <div id={id} hidden={!open} className="tafsir-box swap mt-1 rounded-2xl bg-secondary/60 px-4 py-3.5">{open && <Tafsir s={s} v={v} />}</div></>
}
