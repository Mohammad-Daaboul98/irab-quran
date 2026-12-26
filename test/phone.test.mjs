import test from 'node:test'
import assert from 'node:assert/strict'
import { boot } from './app.mjs'
import { place, shareSpot } from '../src/phone.ts'
const ip = (v, rest = 'Mobile/15E148 Safari/604.1') => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${v} ${rest}`
const an = (x = '', rest = '') => `Mozilla/5.0 (Linux; Android 10; K${x}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36${rest}`
test('التثبيت يعرف الهاتف والمتصفح وموضع زر المشاركة', () => {
  const ios = r => ({ phone: 'ios', right: r }), and = r => ({ phone: 'android', right: r })
  assert.deepEqual(place(ip('Version/18.6')), ios(true)); assert.deepEqual(place(ip('CriOS/143.0')), ios(false)); assert.deepEqual(place(ip('FxiOS/140.0')), ios(false))
  assert.deepEqual(place(ip('', 'Mobile/15E148 [FBAN/FBIOS;FBAV/500]')), ios(false)); assert.deepEqual(place(ip('', 'Mobile/15E148 Instagram 400')), ios(false)); assert.deepEqual(place(ip('', 'Mobile/15E148')), ios(false))
  assert.deepEqual(place('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15', true), ios(true))
  assert.deepEqual(place(an()), and(true)); assert.deepEqual(place(an('; wv')), and(false)); assert.deepEqual(place(an('', ' Instagram 400')), and(false))
  assert.equal(place('Mozilla/5.0 (Windows NT 10.0) Chrome/143 Safari/537').phone, null)
  assert.equal(shareSpot(ip('Version/18.6')), 'bottom'); assert.equal(shareSpot(ip('Version/26.1')), 'dots'); assert.equal(shareSpot('Mozilla/5.0 (Macintosh) Version/18.6 Safari/605'), 'top')
})
const hosted = x => boot({ hosted: true, net: {}, hash: '#home', ...x })
test('زر التثبيت: نافذة المتصفح بضغطة على Android، وصورتان وسهم على iPhone، ولا يعود بعد إخفائه', async () => {
  const a = await hosted({ ua: an() }); await a.until(() => a.btn('ثبّت')); let asked = 0
  const e = new a.w.Event('beforeinstallprompt'); e.prompt = async () => { asked++ }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); a.w.dispatchEvent(e); await new Promise(r => setTimeout(r, 30))
  a.btn('ثبّت').click(); await a.until(() => asked === 1); assert.equal(a.$('.sheet .point'), null); a.close()
  const b = await hosted({ ua: ip('Version/18.6') }); await b.until(() => b.btn('ثبّت')); b.btn('ثبّت').click(); await b.until(() => b.$('.sheet .point')); assert.match(b.$('.sheet').textContent, /إضافة إلى الشاشة الرئيسية/); assert.doesNotMatch(b.$('.sheet').textContent, /انسخ الرابط/)
  b.btn('ليس الآن').click(); await b.until(() => !b.btn('ليس الآن')); await new Promise(r => setTimeout(r, 80)); b.close()
  const c = await hosted({ ua: ip('Version/18.6'), idb: b.idb }); await c.until(() => c.$('.page')); await new Promise(r => setTimeout(r, 150)); assert.equal(c.btn('ليس الآن'), undefined); c.close()
  const d = await hosted({ ua: ip('CriOS/143.0') }); await d.until(() => /افتحه في Safari/.test(d.$('#app').textContent)); assert.ok(d.btn('انسخ الرابط')); d.close()
})
