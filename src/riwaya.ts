import { strFromU8, gunzipSync } from 'fflate'
import { useQuery } from '@tanstack/react-query'
import { add, bytes, index, type Leaf, type Pack } from './pages.ts'
import { useSetting } from './query.ts'
/** قارئ لرواية: ملف واحد لكل سورة. read رقمه في توقيت الآيات عند mp3quran، ومن ليس له توقيت تُسمع السورة معه من أولها */
export interface Voice { id: string; name: string; base: string; read?: number }
export interface Riwaya { id: string; name: string; short: string; qari: string; voices: Voice[] }
const v = (id: string, name: string, read?: number): Voice => ({ id, name, read, base: `https://cdn.mp3quran.net/audio/${id}/` })
export const RIWAYAT: Riwaya[] = [
  { id: 'hafs', name: 'حفص عن عاصم', short: 'حفص', qari: 'عاصم', voices: [] },
  { id: 'shubah', name: 'شعبة عن عاصم', short: 'شعبة', qari: 'عاصم', voices: [v('ahmad-deeban/r2', 'أحمد ديبان', 276)] },
  { id: 'warsh', name: 'ورش عن نافع', short: 'ورش', qari: 'نافع', voices: [v('mahmoud-husary/r3', 'محمود خليل الحصري', 120), v('abdulbasit-abdulsamad/r2', 'عبد الباسط عبد الصمد', 52)] },
  { id: 'qalun', name: 'قالون عن نافع', short: 'قالون', qari: 'نافع', voices: [v('mahmoud-husary/r5', 'محمود خليل الحصري', 270), v('ali-hudhaifi/r2', 'علي الحذيفي', 75)] },
  { id: 'duri', name: 'الدوري عن أبي عمرو', short: 'الدوري', qari: 'أبو عمرو', voices: [v('mahmoud-husary/r4', 'محمود خليل الحصري', 269), v('ahmad-deeban/r6', 'أحمد ديبان', 285)] },
  { id: 'susi', name: 'السوسي عن أبي عمرو', short: 'السوسي', qari: 'أبو عمرو', voices: [v('abdulrasheed-sufi/r2', 'عبد الرشيد صوفي', 65)] },
  { id: 'bazzi', name: 'البزي عن ابن كثير', short: 'البزي', qari: 'ابن كثير', voices: [v('ahmad-deeban/r4', 'أحمد ديبان', 279), v('okasha-kameny/r2', 'عكاشة كميني', 296)] },
  { id: 'qunbul', name: 'قنبل عن ابن كثير', short: 'قنبل', qari: 'ابن كثير', voices: [v('ahmad-deeban/r3', 'أحمد ديبان')] },
]
/** لم نجد لها نصًا منشورًا من جهة معروفة، فلا نعرضها ولا نشتقها من رواية أخرى */
export const MISSING = 'هشام وابن ذكوان عن ابن عامر، وخلف وخلاد عن حمزة، وأبو الحارث والدوري عن الكسائي'
export const riwayaOf = (id: string): Riwaya => RIWAYAT.find(r => r.id === id) ?? RIWAYAT[0]
/** الملف الواحد لا يحمل إلا حفصًا */
export const canRiwaya = (): boolean => !window.__IRAB__
export const useRiwaya = (): Riwaya => riwayaOf(useSetting('riwaya', 'hafs')[0])
/** إعدادات مكان القراءة: لكل رواية مكانها، وحفص يبقى على اسمه القديم */
export const own = (key: string, r: string): string => (r === 'hafs' ? key : `${key}.${r}`)
export const familyOf = (r: string): string => `KFGQPC ${r}`
/** تغيّره إن تغيّرت ملفات public/r، فلا يبقى القديم محفوظًا على الأجهزة */
const V = 1
const loadFamily = (r: string): Promise<void> => add(familyOf(r), () => bytes(`./r/${r}.ttf?v=${V}`))
/** نص الرواية وخطها لا يُحمّلان إلا عند اختيارها، ثم يبقيان على الجهاز */
export async function loadRiwaya(r: string): Promise<Pack> {
  const [raw] = await Promise.all([bytes(`./r/${r}.json?v=${V}`), typeof FontFace === 'undefined' ? undefined : loadFamily(r)]), b64 = JSON.parse(new TextDecoder().decode(raw)) as string
  const d = JSON.parse(strFromU8(gunzipSync(Uint8Array.from(atob(b64), c => c.charCodeAt(0))))) as { pages: Leaf[]; to: number[][]; from: number[][] }
  return { ...index(d.pages), to: d.to, from: d.from }
}
export const useRiwayaPack = (r: string) => useQuery({ queryKey: ['riwaya', r], queryFn: () => loadRiwaya(r), enabled: r !== 'hafs', gcTime: Infinity })
/** العلامة: «2:255» في حفص، و«2:253@warsh» في غيره */
export function markOf(id: string): { s: number; v: number; r: string } { const [ref, r = 'hafs'] = id.split('@'), [s, a] = ref.split(':').map(Number); return { s, v: a, r } }
export const markId = (r: string, s: number, a: number): string => (r === 'hafs' ? `${s}:${a}` : `${s}:${a}@${r}`)
