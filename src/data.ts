import { gunzipSync, strFromU8 } from 'fflate'
/** مقطع من كلمة كما في المصدر. الترتيب مطابق لـ scripts/build_data.py */
export interface Seg { t: string; pos: string; rel: string; ref: string; refText: string; cons: string; kase: '' | 'r' | 'n' | 'j'; mood: '' | 'n' | 'z'; tense: '' | 'p' | 'i' | 'm'; pass: number; pgn: string; deriv: string; lemma: string; root: string; form: string; group: string; affix: string; khabar: '' | '1' | 'x'; sign: string; elided: [string, string][]; warn: number }
export interface Word { text: string; segs: Seg[] }
export type Sura = Word[][]
type RawSeg = (string | number | [string, string][])[]
let packed: string[] | null = null
const cache = new Map<number, Sura>()
declare global { interface Window { __IRAB__?: string[] } }

async function load(): Promise<string[]> {
  if (packed) return packed
  if (window.__IRAB__) return (packed = window.__IRAB__)
  const r = await fetch('./irab.json')
  if (!r.ok) throw new Error(`تعذّر تحميل البيانات (${r.status})`)
  return (packed = (await r.json()) as string[])
}
export function decode(b64: string): Sura {
  const bin = atob(b64); const u = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
  const raw = JSON.parse(strFromU8(gunzipSync(u))) as [string, RawSeg[]][][]
  return raw.map(v => v.map(([text, segs]) => ({ text, segs: segs.map(toSeg) })))
}
function toSeg(a: RawSeg): Seg {
  const s = (i: number): string => (typeof a[i] === 'string' ? (a[i] as string) : '')
  return { t: s(0), pos: s(1), rel: s(2), ref: s(3), refText: s(4), cons: s(5), kase: s(6) as Seg['kase'], mood: s(7) as Seg['mood'], tense: s(8) as Seg['tense'], pass: Number(a[9] || 0), pgn: s(10), deriv: s(11), lemma: s(12), root: s(13), form: s(14), group: s(15), affix: s(16), khabar: s(17) as Seg['khabar'], sign: s(18), elided: Array.isArray(a[19]) ? a[19] : [], warn: Number(a[20] || 0) }
}
export async function getSura(n: number): Promise<Sura> {
  const hit = cache.get(n); if (hit) return hit
  const p = await load(); const s = decode(p[n - 1])
  if (cache.size > 40) cache.delete(cache.keys().next().value as number)
  cache.set(n, s); return s
}
export const SURAS = 'الفاتحة البقرة آل_عمران النساء المائدة الأنعام الأعراف الأنفال التوبة يونس هود يوسف الرعد إبراهيم الحجر النحل الإسراء الكهف مريم طه الأنبياء الحج المؤمنون النور الفرقان الشعراء النمل القصص العنكبوت الروم لقمان السجدة الأحزاب سبأ فاطر يس الصافات ص الزمر غافر فصلت الشورى الزخرف الدخان الجاثية الأحقاف محمد الفتح الحجرات ق الذاريات الطور النجم القمر الرحمن الواقعة الحديد المجادلة الحشر الممتحنة الصف الجمعة المنافقون التغابن الطلاق التحريم الملك القلم الحاقة المعارج نوح الجن المزمل المدثر القيامة الإنسان المرسلات النبأ النازعات عبس التكوير الانفطار المطففين الانشقاق البروج الطارق الأعلى الغاشية الفجر البلد الشمس الليل الضحى الشرح التين العلق القدر البينة الزلزلة العاديات القارعة التكاثر العصر الهمزة الفيل قريش الماعون الكوثر الكافرون النصر المسد الإخلاص الفلق الناس'.split(' ').map(x => x.replace('_', ' '))
export const COUNTS = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6]
/** نص بلا تشكيل للبحث. الألف الصغيرة تُكتب ألفًا، أو تُهمل كما في الإملاء الحديث («الرحمن») */
export function plain(s: string, dagger: 'ا' | '' = 'ا'): string {
  return s.replace(/ـ[\u064b-\u0652]*\u0654/g, 'ء').replace(/ـ/g, '').replace(/و\u0670/g, 'ا').replace(/ى\u0670(?=[\u06d6-\u06ed]*[ء-ي])/g, 'ا').replace(/ى\u0670/g, 'ى').replace(/\u0670/g, dagger).replace(/[ٱأإآا]/g, 'ا').replace(/[^ء-غف-يی ]/g, '')
    .replace(/[ىیي]/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه').replace(/ء/g, '').replace(/ا+/g, 'ا').trim()
}
/** رقم مكتوب بأرقام عربية أو هندية */
export const digits = (t: string): number => +t.trim().replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))) || 0
export const ar = (n: number | string): string => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[+d])
