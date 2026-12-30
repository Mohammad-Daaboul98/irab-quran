import test from 'node:test'
import assert from 'node:assert/strict'
import { boot } from './app.mjs'
const pause = ms => new Promise(r => setTimeout(r, ms))
const V = 'https://mirrors.quranicaudio.com/everyayah/Husary_64kbps/', W = 'https://audio.qurancdn.com/wbw/'
test('الصوت: البسملة قبل أول السورة، ثم الآيات بالترتيب مع إبرازها وتتبع الكلمات', async () => {
  const net = { api: () => ({ audio_files: [{ verse_key: '112:1', segments: [[0, 1, 850, 1370], ['1', '2', '1380', '2090'], [2, 4, 2100, 4610]] }], pagination: { next_page: null } }) }
  const a = await boot({ net }); await a.go('s-112', '#v4'); a.btn('اسمع السورة').click(); await a.until(() => a.played.length === 1)
  assert.equal(a.played[0], V + '001001.mp3'); assert.match(a.$('.player').textContent, /البسملة/); assert.equal(a.$('.verse.playing'), null)
  const el = a.w.__audios[0]; el.end(); await a.until(() => a.played.length === 2); assert.equal(a.played[1], V + '112001.mp3'); assert.ok(a.$('#v1.playing'))
  await pause(30); el.currentTime = 1.5; await a.until(() => a.$('#v1 .say')); assert.deepEqual(a.$$('#v1 .w').map(x => x.classList.contains('say')), [false, true, false, false])
  el.currentTime = 3; await a.until(() => a.$$('#v1 .say').length === 2)
  a.$('.player button').click(); (await a.until(() => a.btn('كرّر الآية'))).click(); el.end(); await a.until(() => a.played.length === 3); assert.equal(a.played[2], V + '112001.mp3'); a.btn('كرّر الآية').click(); a.btn('إغلاق').click(); await a.until(() => !a.$('.sheet'))
  for (const n of [2, 3, 4]) { el.end(); await a.until(() => a.$(`#v${n}.playing`) && a.played.at(-1) === `${V}11200${n}.mp3`) }
  el.end(); await a.until(() => !a.$('.player')); assert.equal(a.$('.say,.playing'), null)
  await a.go('s-1', '#v7'); a.btn('اسمع السورة').click(); await a.until(() => a.played.at(-1) === V + '001001.mp3' && a.$('#v1.playing'))
  a.btn('أغلق المشغّل').click(); await a.go('s-9', '#v129'); a.btn('اسمع السورة').click(); await a.until(() => a.played.at(-1) === V + '009001.mp3')
  a.btn('اسمع', a.$('#v40')).click(); await a.until(() => a.played.at(-1) === V + '009040.mp3'); assert.deepEqual(a.errors, []); a.close()
})
test('الصوت مع الإعراب: كلمة، وآية، وكلمة كلمة، وتغيير القارئ يُحفظ', async () => {
  const net = {}, a = await boot({ net }); await a.go('s-2', '#v286'); a.$$('#v255 .w')[2].click(); await a.until(() => a.btn('اسمع الكلمة'))
  a.btn('اسمع الكلمة').click(); await a.until(() => a.played.at(-1) === W + '002_255_003.mp3'); assert.ok(a.btn('أوقف الصوت', a.$('.sheet'))); a.w.__audios[0].end(); await a.until(() => a.btn('اسمع الكلمة'))
  a.btn('اسمع الآية').click(); await a.until(() => a.played.at(-1) === V + '002255.mp3'); a.btn('إعراب الآية كاملة').click(); await a.until(() => a.btn('كلمة كلمة')); assert.equal(a.$$('.vw').length, 50)
  a.btn('كلمة كلمة').click(); await a.until(() => a.$('.vw.say'))
  for (let i = 1; i < 50; i++) { a.w.__audios[0].end(); await a.until(() => a.played.at(-1) === `${W}002_255_${String(i + 1).padStart(3, '0')}.mp3`); assert.ok(a.$$('.vw')[i].classList.contains('say')) }
  a.w.__audios[0].end(); await a.until(() => !a.$('.vw.say')); a.btn('إغلاق').click(); await a.go('settings', '#nm'); a.btn('القارئ').click(); (await a.until(() => a.$$('.sheet [role=option]').find(x => /العفاسي/.test(x.textContent)))).click(); await pause(60); assert.deepEqual(a.errors, []); a.close()
  const b = await boot({ net: {}, idb: a.idb }); await b.go('s-1', '#v7'); b.btn('اسمع السورة').click(); await b.until(() => b.played[0] === 'https://verses.quran.com/Alafasy/mp3/001001.mp3'); b.close()
})
test('حفظ صوت سورة: يكمل من مكانه، ويعمل والشبكة مقطوعة، ويُحذف. وغير المحفوظ ينبّه', async () => {
  const net = { bad: u => u.endsWith('112003.mp3') }, a = await boot({ net, hosted: true }); await a.go('s-112', '#v4'); a.btn('احفظ صوت السورة').click()
  await a.until(() => /لم يكتمل/.test(a.$('#toast')?.textContent)); await pause(30); assert.equal(net.store.size, 4)
  net.bad = null; net.asked.length = 0; a.btn('احفظ صوت السورة').click(); await a.until(() => /حُفظ الصوت/.test(a.$('#toast').textContent)); assert.deepEqual([...net.asked], [V + '112003.mp3']); assert.equal(net.store.size, 5)
  await pause(30); net.online = false; a.btn('اسمع السورة').click(); await a.until(() => a.played.length === 1); assert.match(a.played[0], /^blob:/)
  for (let i = 2; i <= 5; i++) { a.w.__audios[0].end(); await a.until(() => a.played.length === i); assert.match(a.played.at(-1), /^blob:/) }
  await a.go('s-113', '#v5'); a.btn('اسمع', a.$('#v2')).click(); await a.until(() => /تحتاج إلى إنترنت/.test(a.$('#toast').textContent)); assert.equal(a.$('.player'), null)
  await a.go('settings', '#nm'); await a.until(() => a.btn('احذف الصوت')); assert.match(a.$('.page').textContent, /الإخلاص، محمود خليل الحصري/); a.btn('احذف الصوت').click(); (await a.until(() => a.btn('اضغط مرة ثانية للحذف'))).click()
  await a.until(() => net.store.size === 0); assert.deepEqual(a.errors, []); a.close()
})
test('أيمن سويد: يُختار ويُسمع ويُحفظ، ولا تُطلب مواضع كلمات لا يملكها المصدر', async () => {
  const S = 'https://mirrors.quranicaudio.com/everyayah/Ayman_Sowaid_64kbps/', net = { api: () => { throw new Error('لا يجب أن يُطلب') } }, a = await boot({ net, hosted: true })
  await a.go('settings', '#nm'); a.btn('القارئ').click(); const row = await a.until(() => a.$$('.sheet [role=option]').find(x => /أيمن سويد/.test(x.textContent))); assert.match(a.$('.sheet').textContent, /تسجيل كلمات واحد/); row.click(); await pause(60)
  await a.go('s-112', '#v4'); a.btn('احفظ صوت السورة').click(); await a.until(() => /حُفظ الصوت/.test(a.$('#toast')?.textContent)); assert.deepEqual([...net.asked].filter(u => /mp3$/.test(u)).sort(), ['001001', '112001', '112002', '112003', '112004'].map(x => `${S}${x}.mp3`)); assert.ok(![...net.asked].some(u => u.includes('recitations')))
  await a.go('s-113', '#v5'); a.btn('اسمع السورة').click(); await a.until(() => a.played.length === 1); a.w.__audios[0].end(); await a.until(() => a.played.at(-1) === S + '113001.mp3'); assert.ok(a.$('#v1.playing')); assert.deepEqual(a.errors, []); a.close()
})
test('وديع اليمني: يُختار ويُسمع بالتوقيت للآية والسورة والمصحف ويُحفظ بلا تكرار', async () => {
  const B = 'https://cdn.mp3quran.net/audio/wadee-yamani/r1/'
  const t112 = [
    { ayah: 1, start_time: 1000, end_time: 2600 },
    { ayah: 2, start_time: 3000, end_time: 4600 },
    { ayah: 3, start_time: 5000, end_time: 6600 },
    { ayah: 4, start_time: 7000, end_time: 9000 },
  ]
  const t2 = Array.from({ length: 286 }, (_, i) => ({ ayah: i + 1, start_time: 1000 * (i + 1), end_time: 1000 * (i + 1) + 800 }))
  const net = {
    api: () => { throw new Error('لا يجب أن يُطلب') },
    timing: u => (/surah=112&read=219/.test(u) ? t112 : /surah=2&read=219/.test(u) ? t2 : null),
  }
  const a = await boot({ net, hosted: true })
  await a.go('settings', '#nm'); a.btn('القارئ').click()
  const row = await a.until(() => a.$$('.sheet [role=option]').find(x => /وديع اليمني/.test(x.textContent)))
  assert.ok(row); row.click(); await pause(60)
  // تلاوة آية واحدة (الإخلاص ٢): تقفز إلى بدايتها وتتوقف عند نهايتها
  await a.go('s-112', '#v4'); a.$$('#v2 .w')[0].click(); await a.until(() => a.btn('اسمع الآية'))
  a.btn('اسمع الآية').click()
  const el = await a.until(() => a.w.__audios[0])
  await a.until(() => el.src === `${B}112.mp3` && a.$('.player'))
  el.dispatchEvent(new a.w.Event('loadedmetadata'))
  assert.equal(el.currentTime, 3); assert.equal(el.muted, false)
  el.currentTime = 4.7; el.dispatchEvent(new a.w.Event('timeupdate'))
  await a.until(() => !a.$('.player'))
  a.btn('إغلاق').click(); await a.until(() => !a.$('.sheet'))
  // تلاوة السورة كاملة بالتوقيت
  a.btn('اسمع السورة').click()
  await a.until(() => a.$('#v1.playing') && el.src === `${B}112.mp3`)
  el.currentTime = 3.2; el.dispatchEvent(new a.w.Event('timeupdate'))
  await a.until(() => a.$('#v2.playing'))
  el.end(); await a.until(() => !a.$('.player'))
  // الحفظ بلا إنترنت: يحفظ ملف السورة والتوقيت ويعرض مرة واحدة في الإعدادات
  a.btn('احفظ صوت السورة').click()
  await a.until(() => /حُفظ الصوت/.test(a.$('#toast')?.textContent))
  assert.ok(net.store.has(`${B}112.mp3`))
  assert.ok(net.store.has('https://www.mp3quran.net/api/v3/ayat_timing?surah=112&read=219'))
  net.online = false
  a.btn('اسمع السورة').click()
  await a.until(() => a.played.at(-1)?.startsWith('blob:') && a.$('#v1.playing'))
  el.currentTime = 3.2; el.dispatchEvent(new a.w.Event('timeupdate'))
  await a.until(() => a.$('#v2.playing'))
  a.btn('أغلق المشغّل').click()
  await a.go('settings', '#nm'); await a.until(() => a.btn('احذف الصوت'))
  assert.match(a.$('.page').textContent, /الإخلاص، وديع اليمني/)
  assert.match(a.$('.page').textContent, /محفوظة/)
  assert.doesNotMatch(a.$('.page').textContent, /غير مكتملة|رواية أخرى/)
  assert.equal(a.$$('button').filter(b => b.textContent.trim() === 'احذف الصوت').length, 1)
  a.btn('احذف الصوت').click(); (await a.until(() => a.btn('اضغط مرة ثانية للحذف'))).click()
  await a.until(() => net.store.size === 0)
  // التشغيل من صفحة المصحف (آية الكرسي ٢:٢٥٥)
  net.online = true
  await a.go('a-2-255', '.run.sel')
  a.$('.run.sel').click()
  const panel = await a.until(() => a.$('.ayah-panel'))
  a.btn('اقرأ من هنا', panel).click()
  const page = () => a.$('.leaves > section[aria-hidden=false]')
  await a.until(() => el.src === `${B}002.mp3` && page().querySelector('.run.now[data-v="255"]'))
  el.dispatchEvent(new a.w.Event('loadedmetadata'))
  assert.equal(el.currentTime, 255); assert.equal(el.muted, false)
  el.currentTime = 256.2; el.dispatchEvent(new a.w.Event('timeupdate'))
  await a.until(() => page().querySelector('.run.now[data-v="256"]'))
  a.btn('أغلق المشغّل').click()
  assert.ok(![...net.asked].some(u => u.includes('recitations')))
  assert.deepEqual(a.errors, []); a.close()
})
test('كلمة بلا ملف في المصدر: تُتجاوز في «كلمة كلمة»، وتُنبّه وحدها', async () => {
  const net = { bad: u => u.endsWith('079_001_002.mp3') || u.endsWith('112_001_002.mp3') }, a = await boot({ net }); await a.go('s-112', '#v4'); (await a.until(() => a.btn('إعراب الآية', a.$('#v1')))).click(); await a.until(() => a.btn('كلمة كلمة')); a.btn('كلمة كلمة').click(); await a.until(() => a.played.length === 1)
  a.w.__audios[0].end(); await a.until(() => a.played.length === 2); assert.deepEqual(a.played, [W + '112_001_001.mp3', W + '112_001_003.mp3']); a.btn('أوقف الصوت').click(); a.btn('إغلاق').click(); await a.until(() => !a.$('.sheet'))
  await a.go('s-79', '#v46'); a.$$('#v1 .w')[1].click(); await a.until(() => a.btn('اسمع الكلمة')); a.btn('اسمع الكلمة').click(); await a.until(() => /غير متاح في المصدر/.test(a.$('#toast')?.textContent)); assert.deepEqual(a.errors, []); a.close()
})

const spoken = a => { const u = a.w.__now; a.w.__now = null; u.onend() }
const openIrab = async a => { await a.go('s-112', '#v4'); (await a.until(() => a.btn('إعراب الآية', a.$('#v1')))).click(); (await a.until(() => a.btn('اسمع إعراب الآية'))).click() }
test('سماع الإعراب: القارئ يقول الكلمة ثم يشرحها صوت الجهاز، ولا ينطق الجهاز كلمة من القرآن', async () => {
  const net = { voices: ['en-US', 'ar-SA'] }, a = await boot({ net }); await openIrab(a)
  await a.until(() => a.played.length === 1); assert.equal(a.played[0], W + '112_001_001.mp3'); const el = a.w.__audios[0]
  let n = 0; while (a.$('.player') && n++ < 200) { if (a.w.__now) spoken(a); else if (!el.paused) el.end(); await pause(5) }
  assert.ok(a.w.__said.length >= 5, a.w.__said.join('|')); assert.ok(a.w.__said.every(t => !/[«»\u0670\u06d6-\u06ed]/.test(t))); assert.deepEqual([1, 2, 3, 4].map(w => a.played.includes(`${W}112_001_00${w}.mp3`)), [true, true, true, true]); assert.equal(a.$('.say'), null); assert.deepEqual(a.errors, []); a.close()
})
test('سماع الإعراب: الإيقاف والمتابعة والتالي، وبلا إنترنت يكمل الشرح وحده', async () => {
  const net = { voices: ['ar_SA'] }, a = await boot({ net }); await a.go('s-112', '#v4'); (await a.until(() => a.$$('button').find(b => /اسمع السورة مع إعرابها/.test(b.textContent)))).click()
  await a.until(() => a.played.at(-1) === V + '001001.mp3'); const el = a.w.__audios[0]; el.end(); await a.until(() => a.played.at(-1) === V + '112001.mp3'); assert.ok(a.$('#v1.playing')); el.end(); await a.until(() => a.played.at(-1) === W + '112_001_001.mp3'); el.end(); await a.until(() => a.w.__now)
  const first = a.w.__said.at(-1), count = a.w.__said.length; await a.until(() => a.$('.player').textContent.includes(first)); assert.ok(a.$('#v1.playing .say'))
  a.btn('إيقاف مؤقت').click(); await a.until(() => a.btn('تشغيل')); assert.equal(a.w.__now, null); a.btn('تشغيل').click(); await a.until(() => a.w.__said.length === count + 1); assert.equal(a.w.__said.at(-1), first)
  a.btn('التالية', a.$('.player')).click(); await a.until(() => a.played.at(-1) === W + '112_001_002.mp3')
  net.online = false; a.btn('التالية', a.$('.player')).click(); await a.until(() => /فتسمع الشرح وحده/.test(a.w.document.body.textContent) && a.w.__now); a.btn('أغلق المشغّل').click(); await a.until(() => !a.$('.player')); assert.equal(a.w.__now, null); assert.deepEqual(a.errors, []); a.close()
})
test('سماع الإعراب: بلا صوت عربي يظهر كيف يُضاف ولا يبدأ شيء', async () => {
  const net = {}, a = await boot({ net }); await openIrab(a)
  await a.until(() => /لا يوجد صوت عربي/.test(a.$('.sheet').textContent)); assert.equal(a.played.length, 0); assert.deepEqual(a.w.__said, []); assert.deepEqual(a.errors, []); a.close()
})
