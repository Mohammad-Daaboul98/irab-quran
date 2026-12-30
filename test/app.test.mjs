import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { boot } from './app.mjs'
const pause = ms => new Promise(r => setTimeout(r, ms))
test('الرئيسية تعرض آية وإعرابها', async () => { const a = await boot(); await a.until(() => a.$('.hero .line')); assert.ok(a.$$('.hero .w').length > 0); assert.ok(a.$('.hero .line').textContent.length > 5); a.$$('.hero .quran .w').at(-1).click(); await pause(20); assert.ok(a.$('.hero .line')); assert.deepEqual(a.errors, []); a.close() })
test('المصحف: ضغط كلمة يفتح إعرابها ومصدره، ثم الدرس', async () => {
  const a = await boot(); await a.go('s-1', '#v7'); assert.equal(a.$$('.verse').length, 7)
  a.$('#v2 .w').click(); await a.until(() => a.$('.sheet .line'))
  assert.match(a.$('.sheet').textContent, /مبتدأ، مرفوع وعلامة رفعه الضمة/); assert.match(a.$('.sheet .source').textContent, /Quranic Treebank/)
  a.btn('الكلمة التالية').click(); await a.until(() => /الكلمة ٢/.test(a.$('.sheet').textContent))
  a.$('.sheet .chip').click(); await a.until(() => a.$('.article h1')); await a.until(() => !a.$('.sheet')); assert.deepEqual(a.errors, []); a.close()
})
test('كل الدروس تُفتح، ولكل سؤال جواب واحد، ولكل درس أمثلة قرآنية', async () => {
  const src = readFileSync(new URL('../src/lessons.txt', import.meta.url), 'utf8')
  for (const q of src.split('\n').filter(l => l.startsWith('?'))) { const o = q.split('//')[0].split('|').slice(1).map(x => x.trim()); assert.equal(o.filter(x => x.startsWith('*')).length, 1, q); assert.equal(new Set(o.map(x => x.replace('*', ''))).size, o.length, q); assert.ok(q.includes('//'), q) }
  const ids = src.split('\n').filter(l => l.startsWith('#')).map(l => l.slice(1).split('|').map(x => x.trim())); assert.equal(ids.length, 44)
  const a = await boot()
  for (const [id, , title, find] of ids) { await a.go('l-' + id, '.article'); await a.until(() => a.$('.article h1').textContent === title); await a.until(() => !/يجهّز/.test(a.$('.article').textContent), id); assert.ok(a.$('.quiz h3'), id); if (find !== 'any') assert.ok(a.$$('.qx').length >= 3, `${id} ${a.$$('.qx').length}`) }
  assert.deepEqual(a.errors, []); a.close()
})
test('الدرس يحفظ النتيجة، والخطأ يدخل المراجعة ويبقى بعد إعادة الفتح', async () => {
  const a = await boot(); await a.go('l-fail', '.quiz h3'); let n = 0
  while (!a.$('.result')) { const src = a.$$('.opt'); src[0].click(); n++; const b = await a.until(() => a.$('.answer .main')); b.click(); await a.until(() => !a.$('.answer') ) }
  assert.ok(n >= 3); await pause(80); a.close()
  const b = await boot({ idb: a.idb }); await b.go('lessons', '.lessons .done'); assert.match(b.$('.lead').textContent, /أنهيت ١/)
  await b.go('quiz', '.check'); assert.match((await b.until(() => b.$('.review'))).textContent, /للمراجعة/); b.btn('ابدأ المراجعة').click(); await b.until(() => b.$('.quiz h3')); assert.deepEqual(b.errors, []); b.close()
})
test('التمرين: الأنواع الخمسة تعمل حتى النتيجة', async () => {
  const a = await boot(); let order = 0
  for (let k = 0; k < 4; k++) {
    await a.go('home', '.home'); await a.go('quiz', '.check'); a.btn('ابدأ ١٠ أسئلة').click(); await a.until(() => a.$('.quiz h3'))
    for (let i = 0; i < 10; i++) { assert.match(a.$('.count').textContent, /من ١٠/); if (a.$('.build')) { order++; for (const o of a.$$('.opt')) { o.click(); await pause(5) } } else a.$$('.opt')[i % 3].click(); const c = a.$('.count').textContent; (await a.until(() => a.$('.answer .main'))).click(); await a.until(() => a.$('.count')?.textContent !== c) }
    assert.ok(a.$('.score'))
  }
  assert.ok(order >= 4); assert.deepEqual(a.errors, []); a.close()
})
test('ملاحظة وعلامة ومثال واسم، ونسخة احتياطية واستعادة على جهاز ثانٍ', async () => {
  const a = await boot(); await a.go('s-112', '#v4')
  a.btn('ملاحظة', a.$('#v1')).click(); await a.until(() => a.$('.sheet textarea')); a.type(a.$('.sheet textarea'), 'ملاحظتي <b>'); await pause(20); a.btn('حفظ').click(); await a.until(() => a.btn('ملاحظات (١)'))
  a.btn('علامة', a.$('#v2')).click(); await a.until(() => a.$('#v2 [aria-pressed=true]'))
  await a.go('book-examples', '.tabs'); (await a.until(() => a.btn('مثال جديد'))).click(); const t = await a.until(() => a.$('.sheet input')); a.type(t, 'قرأ الطالب'); await a.until(() => a.$$('.sheet textarea').length === 2); a.type(a.$$('.sheet textarea')[1], 'فاعل مرفوع'); await pause(20); a.btn('حفظ').click(); await a.until(() => a.$('.card h3'))
  let json = ''; a.w.flutter_inappwebview = { callHandler: async (n, x) => { assert.equal(n, 'saveBackup'); json = x } }
  await a.go('settings', '#nm'); a.$$('.row').find(x => /احفظ نسخة/.test(x.textContent)).click(); await a.until(() => json)
  const b = await boot(); await b.go('settings', '#nm'); b.btn('استعد من نص منسوخ').click(); b.type(await b.until(() => b.$('.sheet textarea')), '{"app":"x"}'); await pause(20); b.btn('حفظ').click(); await b.until(() => /ليست من هذا التطبيق/.test(b.$('#toast')?.textContent))
  await b.until(() => !b.$('.sheet')); b.btn('استعد من نص منسوخ').click(); b.type(await b.until(() => b.$('.sheet textarea')), json); await pause(20); b.btn('حفظ').click(); await b.until(() => /استُعيد/.test(b.$('#toast').textContent))
  await b.go('book-notes', '.card'); assert.match(b.$('.card').textContent, /ملاحظتي <b>/); await b.go('book-marks', '.card'); await b.go('home', '.home'); await b.go('book-examples', '.card h3')
  await b.go('quiz', '.check'); (await b.until(() => b.btn('اختبرني فيها'))).click(); await b.until(() => b.btn('أظهر الإعراب')); b.btn('أظهر الإعراب').click(); (await b.until(() => b.btn('عرفتها'))).click(); await b.until(() => b.btn('النتيجة'))
  await b.go('home', '.home'); await b.go('book-notes', '.card'); b.btn('احذف').click(); (await b.until(() => b.btn('اضغط مرة ثانية للحذف'))).click(); await b.until(() => b.$('.empty')); assert.deepEqual([...a.errors, ...b.errors], []); a.close(); b.close()
})
test('البحث في القرآن بلا تشكيل', async () => {
  const a = await boot(); await a.go('index', '.suras'); assert.equal(a.$$('.suras li').length, 114); const i = a.$('input')
  for (const [q, ref] of [['قل هو الله احد', 'a-112-1'], ['الحمد لله رب العالمين', 'a-1-2'], ['يخشى الله من عباده العلماء', 'a-35-28'], ['الصلاة', ''], ['يا ايها الذين امنوا', ''], ['ذلك الكتاب', 'a-2-2'], ['السماوات والارض', ''], ['بسم الله الرحمن الرحيم', 'a-1-1'], ['الزكاة', ''], ['ان مع العسر يسرا', 'a-94-6'], ['إياك نعبد', 'a-1-5'], ['الرحمن على العرش', 'a-20-5'], ['مالك يوم الدين', 'a-1-4']]) { a.type(i, q); await pause(400); await a.until(() => a.$('.hits h2') && !/يبحث/.test(a.$('.hits').textContent)); const h = a.$$('.hit').map(x => x.getAttribute('href')); assert.ok(h.length, q); if (ref) assert.ok(h.includes('#' + ref), `${q} ${h}`) }
  assert.deepEqual(a.errors, []); a.close()
})
test('بلا IndexedDB يعمل وينبّه', async () => { const a = await boot({ idb: null }); await a.until(() => a.$('.hero')); assert.match(a.$('.home').textContent, /يضيع عند إغلاق/); assert.deepEqual(a.errors, []); a.close() })
test('عامل الخدمة: بعد التثبيت كل ملفات النسخة تأتي من الجهاز والشبكة مقطوعة', async () => {
  const code = readFileSync(new URL('../dist/sw.js', import.meta.url), 'utf8'), on = {}, store = new Map(), base = 'https://app.test/x/'; let online = true, skipped = 0, had = ['irab-abc123', 'audio-v1']; const gone = []
  const U = r => new URL(typeof r === 'string' ? r : r.url, base).href.split('?')[0]
  const fetch = async r => { if (!online) throw new Error('offline'); const p = U(r).slice(base.length) || 'index.html'; return new Response(readFileSync(new URL('../dist/' + p, import.meta.url))) }
  const cache = { addAll: async l => { for (const r of l) store.set(U(r), await fetch(r)) }, match: async r => store.get(U(r))?.clone() }
  vm.runInNewContext(code, { self: { addEventListener: (n, f) => { on[n] = f }, skipWaiting: async () => { skipped++ }, clients: { claim: async () => {} } }, caches: { open: async () => cache, keys: async () => had, delete: async k => { gone.push(k) } }, Request: class { constructor(u) { this.url = new URL(u, base).href } }, URL, location: { origin: 'https://app.test' }, fetch })
  let p; on.install({ waitUntil: x => { p = x } }); await p; online = false; assert.equal(skipped, 1)
  on.activate({ waitUntil: x => { p = x } }); await p; assert.deepEqual(gone, ['irab-abc123'])
  had = ['irab-2-old', 'audio-v1']; online = true; on.install({ waitUntil: x => { p = x } }); await p; assert.equal(skipped, 1); on.message({ data: 'update' }); assert.equal(skipped, 2); online = false
  const ask = async (u, mode = 'cors') => { let r; on.fetch({ request: { url: base + u, method: 'GET', mode }, respondWith: x => { r = x } }); return await r }
  const html = await (await ask('', 'navigate')).text(); assert.match(html, /id="app"/)
  for (const f of [...html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)].map(m => m[1])) assert.ok(await ask(f), f)
  assert.equal(JSON.parse(await (await ask('irab.json')).text()).length, 114)
})
test('زر الرجوع يغلق اللوح أولًا ثم يرجع شاشة، والسور والآيات تُختار من لوح', async () => {
  const a = await boot(); await a.until(() => a.$('.hero')); await a.go('index', '.suras'); await a.go('s-2', '#v286'); a.btn('اذهب إلى آية').click(); (await a.until(() => a.btn('آية 255', a.$('.sheet') ?? a.w.document.createElement('p')))).click()
  await a.until(() => a.w.location.hash === '#s-2-255' && !a.$('.sheet')); a.$('#v3 .w').click(); await a.until(() => a.$('.sheet .line')); a.w.history.back(); await a.until(() => !a.$('.sheet')); assert.equal(a.w.location.hash, '#s-2-255')
  a.w.history.back(); await a.until(() => a.w.location.hash === '#s-2'); a.w.history.back(); await a.until(() => a.$('.suras')); await a.go('quiz', '.check'); a.btn('من أين الآيات؟').click(); await a.until(() => a.$$('.sheet [role=option]').length === 115)
  a.type(a.$('.sheet input'), 'الكهف'); await a.until(() => a.$$('.sheet [role=option]').length === 1); a.$('.sheet [role=option]').click(); await a.until(() => /الكهف/.test(a.btn('من أين الآيات؟').textContent)); assert.deepEqual(a.errors, []); a.close()
})

const wait = ms => new Promise(r => setTimeout(r, ms))
const answer = async (a, pickOne) => {
  for (let i = 0; i < 12 && a.$('.pickone'); i++) { const slot = a.$('.pickone').closest('[data-slot]').dataset.slot, o = a.$$('.pickone'); pickOne(slot, o).click(); await wait(8) }
}
test('امتحان الإعراب: يصحّح كل جزء وحده، ويعطي علامة من عشرة وقائمة الأخطاء، ويحفظ العلامة', async () => {
  const a = await boot(); let right = 0, total = 0, wrong = 0
  await a.go('exam', '.page'); (await a.until(() => a.btn('ابدأ الامتحان'))).click()
  for (let n = 0; n < 5; n++) {
    await a.until(() => a.$('.exam .pickone')); assert.match(a.$('.count').textContent, /من ٥/); await answer(a, (_, o) => o[0])
    await a.until(() => !a.btn('صحّح إعرابي').disabled); a.btn('صحّح إعرابي').click(); await a.until(() => a.$('.fixes'))
    const v = a.$$('.fixes li').map(x => x.dataset.verdict); right += v.filter(x => x === 'right').length; wrong += v.filter(x => x === 'wrong').length; total += v.filter(x => x !== 'near').length
    for (const li of a.$$('.fixes li[data-verdict=wrong]')) assert.match(li.textContent, /الصحيح: /)
    a.$('.main').click(); await wait(20)
  }
  await a.until(() => a.$('.score')); const m = right === total ? 10 : Math.min(9.5, Math.round(right / total * 20) / 2), ar = String(m).replace('.', '٫').replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d])
  assert.equal(a.$('.score').textContent, `${ar} من ١٠`); assert.equal(a.$$('.result .fixes li').length, wrong); if (wrong) assert.ok(a.$('.result a[href^="#l-"]'))
  await wait(80); const idb = a.idb; assert.deepEqual(a.errors, []); a.close()
  const b = await boot({ idb }); await b.go('exam', '.marks'); assert.match(b.$('.marks').textContent, new RegExp(`آخر علامة ${ar}`)); await b.go('quiz', '.check'); assert.match(b.$('a[href="#exam"]').textContent, /آخر علامة/); b.close()
})
test('امتحان الإعراب: «لا أعرف الباقي» يصحّح الناقص غلطًا، وتغيير النوع يمسح ما بعده', async () => {
  const a = await boot(); await a.go('exam', '.page'); (await a.until(() => a.btn('ابدأ الامتحان'))).click(); await a.until(() => a.$('.pickone'))
  a.btn('اسم').click(); await a.until(() => a.btn('مبتدأ')); a.btn('مبتدأ').click(); await wait(10); a.$('[data-slot=type] button').click(); await a.until(() => a.btn('فعل')); a.btn('فعل').click(); await a.until(() => a.btn('ماضٍ')); assert.equal(a.$('[data-slot=role]'), null)
  a.btn('لا أعرف الباقي، صحّح').click(); await a.until(() => a.$('.fixes')); assert.match(a.$('.fixes').textContent, /لم تجب/); assert.deepEqual(a.errors, []); a.close()
})
test('التفسير: يفتح تحت الآية ويُغلق، بنص المصدر كاملًا لكل آيات القرآن، ومدى الآيات المفسّرة معًا', async () => {
  const { gunzipSync } = await import('node:zlib'), { TAFSIR, IRAB } = await import('./app.mjs')
  const all = TAFSIR.map(x => JSON.parse(gunzipSync(Buffer.from(x, 'base64')))); let n = 0
  all.forEach((S, s) => { let next = 1; for (const [a, b, t] of S) { assert.equal(a, next, `${s + 1}:${a}`); assert.ok(b >= a && t.trim()); next = b + 1; n += b - a + 1 } assert.equal(next - 1, JSON.parse(gunzipSync(Buffer.from(IRAB[s], 'base64'))).length) }); assert.equal(n, 6236)
  const a = await boot(); await a.go('s-112', '#v4'); const b = () => a.btn('تفسير الآية', a.$('#v2')); b().click()
  await a.until(() => a.$('#v2 .tafsir')); assert.equal(a.$('#v2 .tafsir').textContent, all[111][1][2]); assert.equal(b().getAttribute('aria-expanded'), 'true'); assert.match(a.$('#v2').textContent, /التفسير الميسر/); assert.equal(a.$$('.tafsir').length, 1)
  b().click(); await a.until(() => !a.$('.tafsir'))
  await a.go('s-93', '#v11'); a.btn('تفسير الآية', a.$('#v2')).click(); await a.until(() => /تفسير الآيات ١ إلى ٣ معًا/.test(a.$('#v2').textContent)); assert.deepEqual(a.errors, []); a.close()
})
test('المصحف: ٦٠٤ صفحات بأسطر المطبوع، وضغط آية يفتح خياراتها، والتقليب يحفظ المكان', async () => {
  const { gunzipSync } = await import('node:zlib'), { PAGES } = await import('./app.mjs'), un = x => JSON.parse(gunzipSync(Buffer.from(x, 'base64')))
  const glyph = un(PAGES.glyph), text = un(PAGES.text), seen = new Set(); assert.equal(glyph.length, 604)
  const starts = { 1: '1:1', 22: '2:142', 50: '3:1', 77: '4:1', 201: '9:93', 293: '17:105', 582: '78:1', 604: '112:1' }
  glyph.forEach((p, i) => { assert.equal(p.l.length, i < 2 ? 8 : 15); if (starts[i + 1]) assert.ok(p.l.some(l => l[0] === 't' && l[1].some(r => `${r[0]}:${r[1]}` === starts[i + 1])), starts[i + 1]); p.l.forEach((l, j) => { const m = text[i].l[j]; assert.equal(l[0], m[0]); if (l[0] === 't') { l[1].forEach((r, k) => { assert.deepEqual(r.slice(0, 2), m[1][k].slice(0, 2)); seen.add(`${r[0]}:${r[1]}`) }) } }) }); assert.equal(seen.size, 6236)
  const net = {}, a = await boot({ net }); await a.go('mushaf', '.leaf .run'); assert.ok(a.$('.leaves > section:not([aria-hidden=true]) [aria-label="الصفحة ١"]')); assert.equal(a.$$('.leaves > section').length, 604); assert.ok(a.$$('.leaf').length <= 3)
  await a.go('a-2-255', '.run.sel'); const page = () => a.$('.leaves > section[aria-hidden=false]'); assert.ok(page().querySelector('[aria-label="الصفحة ٤٢"]'))
  page().querySelector('.run[data-v="255"]').click(); await a.until(() => a.$('.ayah-panel')); assert.match(a.$('.ayah-panel').textContent, /البقرة ٢٥٥/)
  a.btn('التفسير', a.$('.ayah-panel')).click(); await a.until(() => a.$('.ayah-panel .tafsir')); const one = a.$('.ayah-panel .tafsir').textContent; page().querySelector('.run[data-v="256"]').click(); await a.until(() => /٢٥٦/.test(a.$('.ayah-panel b').textContent) && a.$('.ayah-panel .tafsir') && a.$('.ayah-panel .tafsir').textContent !== one)
  a.btn('علامة', a.$('.ayah-panel')).click(); await a.until(() => page().querySelector('.run.marked[data-v="256"]'))
  a.btn('اقرأ من هنا', a.$('.ayah-panel')).click(); await a.until(() => a.played.at(-1)?.endsWith('Husary_64kbps/002256.mp3')); await a.until(() => page().querySelector('.run.now[data-v="256"]')); a.w.__audios[0].end(); await a.until(() => a.played.at(-1)?.endsWith('002257.mp3')); await a.until(() => page().querySelector('[aria-label="الصفحة ٤٣"]'))
  a.btn('أغلق المشغّل').click(); a.btn('الصفحة التالية').click(); await a.until(() => page().querySelector('[aria-label="الصفحة ٤٤"]'))
  a.btn('العلامات').click(); await a.until(() => /ضع علامة على الصفحة ٤٤/.test(a.$('.sheet')?.textContent)); a.btn('ضع علامة على الصفحة ٤٤').click(); await a.until(() => a.$$('.sheet li').length === 2); [...a.$$('.sheet li button')].find(b => /البقرة ٢٥٦/.test(b.textContent)).click(); await a.until(() => page().querySelector('[aria-label="الصفحة ٤٢"]'))
  await pause(500); await a.go('home', '.hero'); await a.go('mushaf', '.leaf .run'); assert.ok(page().querySelector('[aria-label="الصفحة ٤٢"]')); assert.deepEqual(a.errors, []); a.close()
})
test('البحث يفهم السورة ورقم الآية والصفحة والجزء، ويفتح صفحة الآية', async () => {
  const a = await boot(); await a.go('index', '.suras'); const spot = async q => { a.type(a.$('input'), q); await pause(60); return a.$('.spot a')?.getAttribute('href') ?? null }
  assert.equal(await spot('البقرة ٢٥٥'), '#a-2-255'); assert.equal(await spot('2:255'), '#a-2-255'); assert.equal(await spot('سورة يس آية 58'), '#a-36-58'); assert.equal(await spot('كهف 10'), '#a-18-10'); assert.equal(await spot('صفحة ٥٠'), '#page-50'); assert.equal(await spot('جزء 30'), '#page-582'); assert.equal(await spot('البقرة 287'), null); assert.equal(await spot('آل عمران 7'), '#a-3-7')
  a.type(a.$('input'), 'الله لا اله الا هو الحي القيوم'); await a.until(() => a.$$('.hit').length >= 2); assert.equal(a.$('.hit').getAttribute('href'), '#a-2-255'); assert.ok(a.$('.hit .hit-mark')); await a.go('a-2-255', '.run.sel'); await a.go('page-604', '.leaf [aria-label="الناس ٦"]'); assert.deepEqual(a.errors, []); a.close()
})
test('مثال بكلمات مكررة يحتفظ بإعراب كل موضع، وحذفه ينظّف المراجعة', async () => {
  const a = await boot(); await a.go('book-examples', '.tabs')
  ;(await a.until(() => a.btn('مثال جديد'))).click()
  const inp = await a.until(() => a.$('.sheet input')); a.type(inp, 'في البيت في المساء')
  await a.until(() => a.$$('.sheet textarea').length === 4)
  a.type(a.$$('.sheet textarea')[0], 'حرف جر أول')
  a.type(a.$$('.sheet textarea')[2], 'حرف جر ثان')
  await pause(20); a.btn('حفظ').click()
  await a.until(() => a.$('.card'))
  assert.match(a.$('.card').textContent, /حرف جر أول/)
  assert.match(a.$('.card').textContent, /حرف جر ثان/)
  // أدخل الكلمات في المراجعة عبر التمرين ثم احذف المثال
  await a.go('quiz', '.check'); (await a.until(() => a.btn('اختبرني فيها'))).click()
  await a.until(() => a.btn('أظهر الإعراب')); a.btn('أظهر الإعراب').click()
  ;(await a.until(() => a.btn('لم أعرفها'))).click()
  await pause(40); await a.go('book-examples', '.card')
  a.btn('احذف').click(); (await a.until(() => a.btn('اضغط مرة ثانية للحذف'))).click()
  await a.until(() => a.$('.empty')); await pause(40)
  await a.go('quiz', '.check'); assert.equal(a.$('.review'), null)
  assert.deepEqual(a.errors, []); a.close()
})
test('الروابط التفاعلية في الإعراب، واستكشاف الجذر، والنسخ، والمظهر الورقي', async () => {
  const a = await boot(); await a.go('s-1', '#v7')
  a.$$('#v2 .w')[2].click()
  const link = await a.until(() => a.$('.sheet .ref-link'))
  assert.ok(link)
  const rootBtn = await a.until(() => a.$('.sheet .root-chip'))
  rootBtn.click()
  await a.until(() => /مواضع|آية|آيات/.test(a.$('.sheet').textContent) && !/يبحث عن مواضع/.test(a.$('.sheet').textContent))
  a.btn('إغلاق').click()
  await a.go('settings', '#nm')
  a.btn('ورقي').click()
  await a.until(() => a.w.document.documentElement.dataset.theme === 'sepia')
  assert.deepEqual(a.errors, []); a.close()
})
test('ملخص التقدم وأقواس الإعراب في الرئيسية', async () => {
  const a = await boot()
  await a.until(() => a.$('.hero .line') && a.$('.study-strip'))
  assert.equal(a.$$('.study-strip a').length, 4)
  const words = a.$$('.hero .quran .w')
  let chip = null
  for (const w of words) {
    w.click(); await pause(15)
    chip = a.$('.hero .arc-chip')
    if (chip) break
  }
  assert.ok(chip, 'expected at least one linked word with .arc-chip in daily verse')
  const before = a.$('.hero .quran .w.focus')?.dataset.i
  chip.click()
  await a.until(() => a.$('.hero .quran .w.focus')?.dataset.i !== before)
  assert.deepEqual(a.errors, []); a.close()
})
test('لوح الكلمة: شريط كلمات الآية والتنقل بالأسهم وروابط الإعراب', async () => {
  const a = await boot(); await a.go('s-1', '#v7')
  a.$('#v2 .w').click(); await a.until(() => a.$('.sheet .word-strip'))
  assert.equal(a.$$('.sheet .word-pill').length, 4)
  a.btn('الكلمة التالية').click(); await a.until(() => /الكلمة ٢/.test(a.$('.sheet').textContent))
  a.w.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
  await a.until(() => /الكلمة ٣/.test(a.$('.sheet').textContent))
  assert.ok(a.$('.sheet .arc-chip'))
  a.$$('.sheet .word-pill')[0].click()
  await a.until(() => /الكلمة ١/.test(a.$('.sheet').textContent))
  assert.deepEqual(a.errors, []); a.close()
})
test('القارئ: تفعيل روابط الإعراب يعرض الشريط المضمّن قبل فتح التفاصيل', async () => {
  const a = await boot(); await a.go('s-1', '#v7')
  const sw = await a.until(() => a.$('[aria-label="أظهر روابط الإعراب"]'))
  sw.click(); await a.until(() => sw.getAttribute('aria-checked') === 'true')
  a.$$('#v2 .w')[2].click()
  const openBtn = await a.until(() => a.btn('افتح التفاصيل', a.$('#v2')))
  assert.equal(a.$('.sheet'), null)
  assert.ok(a.$('#v2 .arc-chip'))
  openBtn.click(); await a.until(() => a.$('.sheet .word-strip'))
  assert.match(a.$('.sheet').textContent, /الكلمة ٣/)
  assert.deepEqual(a.errors, []); a.close()
})
test('القارئ: تصفية وتمييز حالة إعرابية من مفتاح الألوان', async () => {
  const a = await boot(); await a.go('s-1', '#v7')
  const marfoo = await a.until(() => a.btn('مرفوع', a.$('.legend')))
  marfoo.click()
  await a.until(() => marfoo.getAttribute('aria-pressed') === 'true' && a.$('.reader.filter-r'))
  assert.ok(a.btn('إظهار الكل'))
  marfoo.click()
  await a.until(() => marfoo.getAttribute('aria-pressed') === 'false' && !a.$('.reader.filter-r'))
  assert.deepEqual(a.errors, []); a.close()
})
test('الرئيسية: أزرار التنقل بين كلمات آية اليوم وعنوان الصفحة الديناميكي', async () => {
  const a = await boot(); await a.until(() => a.$('.hero .line'))
  assert.equal(a.w.document.title, 'إعراب القرآن وتعلّم الإعراب')
  assert.equal(a.$('.hero .quran .w.focus')?.dataset.i, '1')
  a.btn('الكلمة التالية في آية اليوم').click()
  await a.until(() => a.$('.hero .quran .w.focus')?.dataset.i === '2')
  a.btn('الكلمة السابقة في آية اليوم').click()
  await a.until(() => a.$('.hero .quran .w.focus')?.dataset.i === '1')
  await a.go('s-1', '#v7')
  await a.until(() => /سورة الفاتحة/.test(a.w.document.title))
  await a.go('lessons', '.lessons')
  await a.until(() => /الدروس/.test(a.w.document.title))
  assert.deepEqual(a.errors, []); a.close()
})
test('المصحف: شريط حجم الخط الحي يبدّل الصفحة إلى التدفق المرن ويعيدها', async () => {
  const a = await boot({ net: {} })
  await a.go('a-2-255', '.run.sel')
  const linesEl = a.$('.leaves > section[aria-hidden=false] .leaf-lines')
  assert.ok(linesEl)
  linesEl.style.fontSize = '22.24px'
  linesEl.style.setProperty('--row', '46px')
  a.btn('حجم خط القرآن').click()
  const bar = await a.until(() => a.$('.size-bar'))
  assert.ok(bar)
  a.btn('تكبير خط القرآن', bar).click()
  const flowEl = await a.until(() => a.$('.leaves > section[aria-hidden=false] .leaf-flow'))
  assert.notEqual(flowEl, linesEl)
  assert.equal(flowEl.style.fontSize, '')
  assert.equal(flowEl.style.getPropertyValue('--row'), '')
  a.btn('تكبير خط القرآن', bar).click()
  await a.until(() => /١٢٠٪/.test(bar.textContent))
  const run255 = await a.until(() => a.$('.leaves > section[aria-hidden=false] .leaf-flow .run[data-v="255"]'))
  run255.click()
  await a.until(() => a.$('.ayah-panel'))
  assert.match(a.$('.ayah-panel').textContent, /البقرة ٢٥٥/)
  a.btn('حجم خط القرآن').click()
  const bar2 = await a.until(() => a.$('.size-bar'))
  a.btn('إعادة الحجم الافتراضي', bar2).click()
  await a.until(() => a.$('.leaves > section[aria-hidden=false] .leaf-lines'))
  assert.deepEqual(a.errors, []); a.close()
})



