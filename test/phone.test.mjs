import test from 'node:test'
import assert from 'node:assert/strict'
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
