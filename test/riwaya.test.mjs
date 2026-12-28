import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { boot } from './app.mjs'
const pause = ms => new Promise(r => setTimeout(r, ms))
const pack = id => { const x = JSON.parse(gunzipSync(Buffer.from(JSON.parse(readFileSync(new URL(`../public/r/${id}.json`, import.meta.url), 'utf8')), 'base64'))); return Array.isArray(x) ? { pages: x } : x }
const firsts = pages => { const m = new Map(); pages.forEach((p, i) => p.l.forEach(l => l[0] === 't' && l[1].forEach(([s, v]) => m.has(`${s}:${v}`) || m.set(`${s}:${v}`, i + 1)))); return m }
test('الروايات: عدد آيات كل رواية، وكل آية في صفحة، والمقابلة مع حفص، ومواضع السور', () => {
  const hafs = firsts(pack('hafs').pages), counts = { shubah: 6236, warsh: 6214, qalun: 6214, duri: 6217, susi: 6218, bazzi: 6220, qunbul: 6220 }
  for (const [id, n] of Object.entries(counts)) {
    const d = pack(id), at = firsts(d.pages)
    assert.equal(d.pages.length, 604, id); assert.equal(at.size, n, id); assert.equal(d.to.flat().length, n, id); assert.equal(d.from.flat().length, 6236, id)
    // كل سورة تبدأ في الصفحة نفسها، والآية المقابلة في الصفحة نفسها أو التي تليها، فأرقام الأجزاء صالحة للروايات كلها
    for (let s = 1; s <= 114; s++) assert.equal(at.get(`${s}:1`), hafs.get(`${s}:1`), `${id} ${s}`)
    let off = 0
    for (const [k, p] of hafs) { const [s, v] = k.split(':').map(Number); if (Math.abs(at.get(`${s}:${d.from[s - 1][v - 1]}`) - p) > 1) off++ }
    assert.equal(off, 0, id)
  }
  const warsh = pack('warsh'); assert.equal(warsh.from[1][254], 253); assert.equal(warsh.to[1][0], 1)
})
test('ورش: يُختار من المصحف، ولا يظهر عليه إعراب ولا تفسير، والعلامة والتلاوة برقمه، والرجوع إلى حفص', async () => {
  const starts = Array.from({ length: 285 }, (_, i) => ({ ayah: i + 1, start_time: 1000 * (i + 1), end_time: 1000 * (i + 2) })), net = { timing: u => (/surah=2&read=120/.test(u) ? starts : null) }
  const a = await boot({ net, hosted: true }), page = () => a.$('.leaves > section[aria-hidden=false]'); await a.go('a-2-255', '.run.sel')
  a.btn('خيارات المصحف').click(); (await a.until(() => a.$$('.sheet button').find(b => /حفص عن عاصم/.test(b.textContent)))).click()
  await a.until(() => a.$$('.sheet [role=option]').length === 8); assert.match(a.$('.sheet').textContent, /هشام/)
  a.$$('.sheet [role=option]').find(x => /ورش/.test(x.textContent)).click(); await a.until(() => /رواية ورش/.test(page()?.textContent))
  assert.ok(page().querySelector('[aria-label="الصفحة ٤٢"]')); const run = page().querySelector('.run[data-v="253"]'); assert.match(run.parentElement.style.fontFamily, /KFGQPC warsh/)
  run.click(); const panel = await a.until(() => a.$('.ayah-panel')); assert.equal(a.btn('التفسير', panel), undefined); assert.equal(a.btn('الإعراب', panel), undefined); assert.match(panel.textContent, /لرواية حفص وحدها.*٢٥٥/)
  a.btn('علامة', panel).click(); await a.until(() => page().querySelector('.run.marked[data-v="253"]'))
  a.btn('اقرأ من هنا', panel).click(); const el = await a.until(() => a.w.__audios[0]); await a.until(() => a.played.length >= 2); assert.ok(a.played.every(u => u === 'https://cdn.mp3quran.net/audio/mahmoud-husary/r3/002.mp3'))
  el.dispatchEvent(new a.w.Event('loadedmetadata')); assert.equal(el.currentTime, 253); assert.equal(el.muted, false); await a.until(() => page().querySelector('.run.now[data-v="253"]')); assert.match(a.$('.player').textContent, /الحصري/)
  el.currentTime = 254.1; el.dispatchEvent(new a.w.Event('timeupdate')); await a.until(() => page().querySelector('.run.now[data-v="254"]'))
  // قفزة تتجاوز ٣ ثوانٍ (كما عند نوم الهاتف): يجب أن يستمر التتبع إلى الآية الموافقة
  el.currentTime = 258.5; el.dispatchEvent(new a.w.Event('timeupdate')); await a.until(() => page().querySelector('.run.now[data-v="258"]'))
  // آخر السورة ينتقل إلى ملف السورة التالية، ولا توقيت لها هنا فلا تُعلَّم آية
  el.end(); await a.until(() => a.played.at(-1).endsWith('/003.mp3')); await a.until(() => !a.$('.run.now')); a.btn('أغلق المشغّل').click()
  await pause(500); await a.go('home', '.hero'); await a.go('mushaf', '.leaf .run'); assert.match(page().textContent, /رواية ورش/)
  await a.go('a-2-255', '.run.sel'); assert.equal(a.$('.run.sel').dataset.v, '253'); a.$('.run.sel').click(); a.btn('افتحها في حفص', await a.until(() => a.$('.ayah-panel') ?? (a.$('.run.sel') ?? page().querySelector('.run[data-v="253"]')).click())).click()
  await a.until(() => page() && !/رواية ورش/.test(page().textContent) && a.$('.run.sel[data-v="255"]')); assert.equal(page().querySelector('.run.marked'), null)
  await a.go('book-marks', 'article'); assert.match(a.$('article').textContent, /ورش عن نافع/); a.$('article a').click(); await a.until(() => /رواية ورش/.test(page()?.textContent ?? '')); assert.ok(a.$('.run.sel.marked[data-v="253"]')); assert.deepEqual(a.errors, []); a.close()
})
test('رواية لم تُحمّل والشبكة مقطوعة: رسالة وزر رجوع إلى حفص', async () => {
  const net = {}, a = await boot({ net, hosted: true }); net.online = false; a.w.location.hash = 'r-qalun-1-1'
  await a.until(() => a.btn('افتح مصحف حفص')); a.btn('افتح مصحف حفص').click(); await a.until(() => a.$('.leaf')); await pause(20); assert.deepEqual(a.errors, []); a.close()
})
