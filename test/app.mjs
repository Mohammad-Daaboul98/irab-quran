// يشغّل النسخة المبنية نفسها (الملف الواحد) في DOM وهمي مع IndexedDB حقيقي السلوك
import { readFileSync } from 'node:fs'
import { fakes } from './fakes.mjs'
import { JSDOM, VirtualConsole } from 'jsdom'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
const html = readFileSync(new URL('../dist-single/irab-app.html', import.meta.url), 'utf8')
const at = html.indexOf('<script type="module"'), open = html.indexOf('>', at) + 1, end = html.indexOf('</script>', open)
const code = html.slice(open, end), dataAt = html.indexOf('window.__IRAB__='), data = html.slice(dataAt, html.indexOf('</script>', dataAt))
export const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(x => x[1]).join('\n')
const cut = data.indexOf(';window.__TAFSIR__=')
export const IRAB = JSON.parse(data.slice(data.indexOf('['), cut)), TAFSIR = JSON.parse(data.slice(data.indexOf('[', cut), data.indexOf(';window.__PAGES__='))), PAGES = JSON.parse(data.slice(data.indexOf(';window.__PAGES__=') + 18).replace('{glyph:', '{"glyph":').replace(',text:', ',"text":').replace(',font:', ',"font":'))
export async function boot({ idb = new IDBFactory(), hash = '', net = null, hosted = false, ua = '' } = {}) {
  const errors = [], vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errors.push(e.message) }); vc.on('error', e => errors.push(String(e)))
  const dom = new JSDOM('<!doctype html><html lang="ar" dir="rtl"><body><div id="app"></div></body></html>', { url: 'https://app.test/' + hash, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc })
  const w = dom.window
  if (ua) Object.defineProperty(w.navigator, 'userAgent', { value: ua, configurable: true })
  if (idb) { w.indexedDB = idb; w.IDBKeyRange = IDBKeyRange }
  w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.structuredClone = structuredClone; w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; w.PointerEvent ??= w.MouseEvent; w.File ??= File; w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder
  w.addEventListener('unhandledrejection', e => errors.push(String(e.reason)))
  const played = net ? fakes(w, net, IRAB, PAGES) : []
  if (!hosted) { w.__IRAB__ = IRAB; w.__TAFSIR__ = TAFSIR; w.__PAGES__ = PAGES }
  w.eval(`(()=>{${code}\n})()`)
  const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)]
  const until = async (f, what = f) => { for (let i = 0; i < 400; i++) { const r = f(); if (r) return r; await new Promise(r => setTimeout(r, 10)) } throw new Error('timeout: ' + errors.join(' ; ').slice(0, 400) + ' | ' + what + ' | ' + $('#app')?.textContent.slice(0, 200)) }
  const go = async (h, sel) => { w.location.hash = h; await new Promise(r => setTimeout(r, 30)); return until(() => $(sel), sel) }
  const btn = (t, root = w.document) => [...root.querySelectorAll('button,a')].find(b => b.textContent.trim() === t || b.getAttribute('aria-label') === t)
  // React يراقب القيمة، فنكتبها بالطريقة التي يكتب بها المتصفح
  const type = (el, v) => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new w.Event('input', { bubbles: true })) }
  await until(() => $('.page'))
  return { dom, w, $, $$, until, go, btn, type, errors, idb, played, close: () => w.close() }
}
