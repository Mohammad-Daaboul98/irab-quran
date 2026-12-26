// يجهّز public قبل البناء: ينزّل ملفي المصدر بنسخة محددة، يتأكد من بصمتهما، ثم يبني irab.json والأيقونات
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { gunzipSync, gzipSync } from 'node:zlib'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { createExtractorFromData } from 'node-unrar-js'
const GH = 'https://raw.githubusercontent.com'
async function get(url, sha) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`)
  const b = Buffer.from(await r.arrayBuffer()), h = createHash('sha256').update(b).digest('hex')
  if (h !== sha) throw new Error(`بصمة مختلفة: ${url} ${h}`)
  return b
}
// كل الأيقونات من src/logo.svg. عند تغيير الشعار غيّر أسماء الملفات هنا وفي manifest.webmanifest وvite.config.ts، فالهاتف قد لا يلاحظ صورة جديدة بالاسم نفسه
const logo = readFileSync('src/logo.svg', 'utf8')
writeFileSync('public/logo.svg', logo)
for (const n of [180, 192, 512]) writeFileSync(`public/logo-${n}.png`, new Resvg(logo, { fitTo: { mode: 'width', value: n } }).render().asPng())
if (!existsSync('public/irab.json')) {
  mkdirSync('.data', { recursive: true })
  const [rar, text] = await Promise.all([
    get(`${GH}/NoorBayan/quranic/e791af79b8e4f853610da455b87442cedec49118/corpus/Quranic.rar`, '5ad7bdda8bd67bedaa4fd30a4a118d7c588250b7055f43e85f91390ac2ba7813'),
    get(`${GH}/quranacademy/quran-text/37ba07d765ec3487a9b5852aded3e3b3ad2e322e/quran-uthmani.txt`, '0a5926f8e27b8961e619f2d473db9c5466186ab2b56207c964a043336b174a7d')])
  const ex = await createExtractorFromData({ data: new Uint8Array(rar).buffer })
  const csv = [...ex.extract({ files: f => f.name.endsWith('Quranic.csv') }).files][0]?.extraction
  if (!csv) throw new Error('Quranic.csv غير موجود في الأرشيف')
  writeFileSync('.data/Quranic.csv', csv); writeFileSync('.data/text.txt', text)
  execFileSync('python3', ['-I', 'scripts/build_data.py', '.data/Quranic.csv', '.data/text.txt', 'public'], { stdio: ['ignore', 'ignore', 'inherit'] })
}
// التفسير الميسر 1.0.1 من QuranEnc.com. الشبكة التي يُبنى منها قد لا تصل إلى موقعهم، فنأخذ نسخة منشورة من واجهتهم، ببصمة محددة
if (!existsSync('public/tafsir.json')) {
  const { edition, verses } = JSON.parse(gunzipSync(await get(`${GH}/m-alhamry/Quran-text-assets/d551c28c101b535b6274c8bf0093fefdc820684f/data/arabic_moyassar/1.0.1-0be5879f4792c674.json.gz`, '0be5879f4792c674d1a58a202cec0e3420fab11b67559887f17fc1797d892ff8')))
  const counts = JSON.parse(readFileSync('src/data.ts', 'utf8').match(/COUNTS = (\[[\d,]+\])/)[1])
  if (edition.version !== '1.0.1' || Object.keys(verses).length !== 114) throw new Error('نسخة تفسير غير متوقعة')
  writeFileSync('public/tafsir.json', JSON.stringify(counts.map((n, i) => {
    const sura = verses[i + 1], out = []
    if (Object.keys(sura).length !== n) throw new Error(`آيات ناقصة في تفسير السورة ${i + 1}`)
    for (let v = 1; v <= n; v++) {
      const text = sura[v]?.text; if (!text?.trim()) throw new Error(`تفسير ناقص ${i + 1}:${v}`)
      // حين يفسر الكتاب آيات متتالية معًا يكرر المصدر النص نفسه تحت كل آية
      if (out.at(-1)?.[2] === text) out.at(-1)[1] = v; else out.push([v, v, text])
    }
    return gzipSync(JSON.stringify(out), { level: 9 }).toString('base64')
  })))
}
