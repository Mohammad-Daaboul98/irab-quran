// يجهّز public قبل البناء: ينزّل ملفي المصدر بنسخة محددة، يتأكد من بصمتهما، ثم يبني irab.json والأيقونات
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { createExtractorFromData } from 'node-unrar-js'
const GH = 'https://raw.githubusercontent.com'
async function get(url, sha) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`)
  const b = Buffer.from(await r.arrayBuffer()), h = createHash('sha256').update(b).digest('hex')
  if (h !== sha) throw new Error(`بصمة مختلفة: ${url} ${h}`)
  return b
}
function crc(b) { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)) } return ~c >>> 0 }
const chunk = (t, d) => { const h = Buffer.alloc(8), e = Buffer.alloc(4), x = Buffer.concat([Buffer.from(t), d]); h.writeUInt32BE(d.length); h.write(t, 4); e.writeUInt32BE(crc(x)); return Buffer.concat([h, d, e]) }
/** نفس رسم icon.svg: خطوط الحالات الأربع */
function icon(n) {
  const px = Buffer.alloc((n * 3 + 1) * n), k = 512 / n
  const seg = [[176, 11, [[130, 382]], [141, 184, 255]], [232, 11, [[130, 182], [230, 282], [330, 382]], [255, 171, 120]], [288, 11, [130, 172, 214, 256, 298, 340, 382].map(x => [x, x]), [127, 218, 163]], [338, 7, [[130, 382]], [219, 176, 248]], [376, 7, [[130, 382]], [219, 176, 248]]]
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let c = [24, 50, 58]
    for (const [cy, r, runs, col] of seg) for (const [a, b] of runs) { const dx = Math.max(a - x * k, 0, x * k - b), dy = y * k - cy; if (dx * dx + dy * dy <= r * r) c = col }
    px.set(c, y * (n * 3 + 1) + 1 + x * 3)
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(n); h.writeUInt32BE(n, 4); h.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))])
}
for (const n of [180, 192, 512]) writeFileSync(`public/icon-${n}.png`, icon(n))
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
