// يجهّز public قبل البناء: ينزّل ملفي المصدر بنسخة محددة، يتأكد من بصمتهما، ثم يبني irab.json والأيقونات
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { gunzipSync, gzipSync } from 'node:zlib'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { createExtractorFromData } from 'node-unrar-js'
import { qunbulDoc, riwayaPack, textPages } from './riwayat.mjs'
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
// صفحات المصحف: مواضع كلمات كل سطر في خط QCF4 (مصحف المدينة ١٤٤١هـ)، ونص الصفحات نفسها من وثيقة مجمع الملك فهد وخطها
const QCF = `${GH}/MohamadHajjRabee/quran-qcf4/5130511027e769f0a8f4eeb7f00f46bde3788d60`, KFC = `${GH}/namat4131-lgtm/tarjuman-riwayat/c5459f04ba82a2549669eb2e4875277de0143672`
const pack = x => gzipSync(JSON.stringify(x), { level: 9 }).toString('base64')
if (!existsSync('public/r/hafs.json')) {
  mkdirSync('public/r', { recursive: true })
  const doc = JSON.parse(await get(`${KFC}/data/riwayat/hafs.json`, 'cd23e73b19bcd2ef69c1e022eb096e679bd131fc7d33e82f15ee16edb5ad706e'))
  writeFileSync('public/r/hafs.ttf', await get(`${KFC}/fonts/riwayat/kfgqpc-hafs-v30.ttf`, 'c9dd7e71a454565b13d89e5e6f2663a918acb0a20a23eea31eccb32a3aeec47a'))
  const text = textPages(doc)
  const glyph = [], h = createHash('sha256')
  for (let n = 1; n <= 604; n += 40) {
    const some = await Promise.all(Array.from({ length: Math.min(40, 605 - n) }, async (_, i) => { const r = await fetch(`${QCF}/pages/${String(n + i).padStart(3, '0')}.json`); if (!r.ok) throw new Error(`${r.status} صفحة ${n + i}`); return Buffer.from(await r.arrayBuffer()) }))
    for (const b of some) { h.update(b); glyph.push(JSON.parse(b)) }
  }
  if (h.digest('hex') !== 'ea5335c72e55c393aeea6899f90601edef83fefded9d50e0290b8e17d0d231cd') throw new Error('بصمة مختلفة لصفحات QCF4')
  const pages = glyph.map(p => ({ f: +p.font.slice(-2), l: p.lines.map(l => {
    const w = l.words, one = w[0].type
    if (one === 'surah_header') return ['h', w[0].sura, w[0].char]
    if (one === 'bismillah') return ['b', w.map(x => x.char).join('')]
    const runs = []
    for (const x of w) { const [s, v] = x.verse_key.split(':').map(Number), r = runs.at(-1); if (r?.[0] === s && r[1] === v) r[2] += x.char; else runs.push([s, v, x.char]) }
    return ['t', runs]
  }) }))
  // المصدران مستقلان. نتأكد أن كل سطر فيهما يحمل الآيات نفسها، فلا تظهر صفحة لا تطابق المطبوع
  pages.forEach((p, i) => { const a = p.l.map(l => l[0] + (l[0] === 't' ? l[1].map(r => `${r[0]}:${r[1]}`) : '')), b = text[i].l.map(l => l[0] + (l[0] === 't' ? l[1].map(r => `${r[0]}:${r[1]}`) : '')); if (a.join() !== b.join()) throw new Error(`الصفحة ${i + 1} تختلف بين المصدرين`) })
  writeFileSync('public/pages.json', JSON.stringify(pack(pages))); writeFileSync('public/r/hafs.json', JSON.stringify(pack(text)))
}
// الروايات الأخرى: وثيقة المجمع لكل رواية وخطها. ولقنبل نص المجمع نفسه منشورًا آيةً آية
const RIWAYAT = {
  shubah: ['708fbff436d7a8009141c6ff487435bd8203211e6dfbeb17f485bb03254674b3', '33d18146ea1a7f6bb61acf580697bb10f816a1273acbd72f2b069ab76c9d7b9b'],
  warsh: ['4b887f166a97b5427a6a4415899e6b98b3d6d21b027e447cd7b83c2569320409', '3bbbc5322c3f6d7db55747500d81ee3717431c56f830cf141afde957c6410675'],
  qalun: ['0aa19491ded531f5037231d3cd0900e6787d059a922d5e2f5fa2fb6028368d8e', '8a9e3d5e098d861991022b80c4980f6ecacb540a7218aae0052ba82935238d36'],
  duri: ['6957cd6c6c4b19bfbc15ac00b36d7ce48a4ac095d83eafd6a3270918fa3057d5', '3a862f8e4ba9b7fd024e2b74981026eb5a901cb292e2b43766795112a35a6b45', 20],
  susi: ['9fa4d9d8cd6c9a475b3e026109836ae7fd700722b007568a191a07b8cc97b9a3', '307d92fed0c658e4361a522e2907529463831cebfd6c26b805060ab6b28938d1'],
  bazzi: ['badf3c2fd3fa8202d79b2591752f540d61d9e3230e8cdf4feaa7e3fe4242cc77', 'af5c64eb81cef698f308312ade9a4d3de98a6e3d810aab33b54c7ac51289edf1'],
}
if (!existsSync('public/r/qunbul.json')) {
  const json = async (id, sha) => JSON.parse(await get(`${KFC}/data/riwayat/${id}.json`, sha)), QUN = `${GH}/thetruetruth/quran-data-kfgqpc/281dbbe8eed1370daa5a023b6cd81655cbfd6473/qumbul`
  const hafs = await json('hafs', 'cd23e73b19bcd2ef69c1e022eb096e679bd131fc7d33e82f15ee16edb5ad706e'); let bazzi
  const put = (id, doc, font) => { const { pages, to, from } = riwayaPack(doc, hafs); writeFileSync(`public/r/${id}.ttf`, font); writeFileSync(`public/r/${id}.json`, JSON.stringify(pack({ pages, to, from }))) }
  for (const [id, [sha, font, v = 30]] of Object.entries(RIWAYAT)) { const doc = await json(id, sha); if (id === 'bazzi') bazzi = doc; put(id, doc, await get(`${KFC}/fonts/riwayat/kfgqpc-${id}-v${v}.ttf`, font)) }
  const rows = JSON.parse(await get(`${QUN}/data/QumbulData_v07.json`, '3a0377bd943def12711b15cc71a65214fb902a5df70240b87df13c7b516a7888'))
  put('qunbul', qunbulDoc(rows, bazzi), await get(`${QUN}/font/qumbul.7.ttf`, 'a9ca4c7b40a7c295236271dd8559caa4ae45cc226c14ab039b5c1021cbc10c9d'))
}
