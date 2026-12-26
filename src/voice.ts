import type { Seg, Sura } from './data.ts'
import { plain } from './data.ts'
import { fixed, irab } from './irab.ts'
import { createStore } from './ui.ts'
/** شرح الإعراب بصوت الجهاز. كلمات القرآن لا ينطقها هذا الصوت أبدًا: كل كلمة قرآنية في الشرح تُسمع من تسجيل القارئ */

/* ---------- نص الشرح ---------- */
/** جزء من الشرح: جملة يقولها صوت الجهاز، أو كلمة من القرآن موضعها [آية، كلمة] تُسمع من التسجيل */
export type Part = { text: string } | { word: [number, number] }
const LETTER: Record<string, string> = { 'و': 'الواو', 'ف': 'الفاء', 'ب': 'الباء', 'ل': 'اللام', 'ك': 'الكاف', 'س': 'السين', 'أ': 'الهمزة', 'ء': 'الهمزة', 'ت': 'التاء', 'ي': 'الياء' }
const letters = (t: string): string => t.replace(/[^ء-غف-يٱی]/g, '')
/** تقدير لا يوجد في المصحف، مثل الضمير المستتر، فيقوله صوت الجهاز بعد حذف علامات الرسم */
const easy = (t: string): string => t.replace(/[ـ\u0670\u06d6-\u06ed]/g, '').replace(/ٱ/g, 'ا').replace(/ی/g, 'ي')
/** يحوّل سطر الإعراب المكتوب إلى أجزاء مسموعة */
function lineParts(text: string, seg: Seg, here: [number, number], sura: Sura): Part[] {
  const out: Part[] = [], add = (t: string): void => { const x = t.replace(/ ?\([^)]*\)/g, '').replace(/([بل])ـ/g, '$1').replace(/^[\s،)]+|[\s،(]+$/g, ''); if (x) out.push({ text: x }) }
  const at = seg.refText ? text.indexOf(`«${seg.refText}»`) : -1
  if (at < 0) { add(text.replace(/[«»]/g, '')); return out }
  let before = text.slice(0, at).replace(/[«»]/g, ''); const after = text.slice(at + seg.refText.length + 2).replace(/[«»]/g, ''), m = /^(\d+):(\d+)$/.exec(seg.ref), word = m && sura[+m[1] - 1]?.[+m[2] - 1]
  if (!m || !word) { add(before.replace(/ـ$/, '') + easy(seg.refText) + after); return out }
  if (before.endsWith('(')) { add(before.replace(/ \($/, '') + after.replace(/^\)/, '')); return out }
  const mine = +m[1] === here[0] && +m[2] === here[1], whole = plain(word.text) === plain(seg.refText), jarr = /جر(?:ور)? بـ$/.test(before)
  if (jarr) before = before.replace(/بـ$/, 'بحرف الجر') + (mine ? ' الذي قبله' : whole ? '' : ' في كلمة')
  else before = before.replace(/([بل])ـ$/, '$1').replace(/ما فيه $/, 'ما في ') + (mine ? 'ما معه في الكلمة نفسها' : whole || /ما فيه $/.test(before) ? 'كلمة' : 'ما في كلمة')
  if (mine) add(before + after)
  else { add(before); out.push({ word: [+m[1], +m[2]] }); add(after) }
  return out
}
export function wordParts(sura: Sura, s: number, v: number, w: number): Part[] {
  const word = sura[v - 1][w - 1], main = word.segs.filter(x => x.pos !== 'DET')
  return word.segs.flatMap((raw, i) => {
    if (raw.pos === 'DET') return []
    const key = `${s}:${v}:${w}:${i}`, seg = fixed(raw, key), one = letters(raw.t)
    const parts = irab(raw, key, word.segs[i - 1]).filter(l => l.kind !== 'fix').flatMap(l => lineParts(l.text, seg, [v, w], sura))
    const lead = main.length < 2 ? '' : one.length === 1 && !/^(V|N|PN|ADJ|PRON)$/.test(raw.pos) && LETTER[one] ? `${LETTER[one]}، ` : /^(N|PN|ADJ)$/.test(raw.pos) ? 'والاسم، ' : ''
    if (lead && parts[0] && 'text' in parts[0]) parts[0] = { text: lead + parts[0].text }
    return parts
  })
}

/* ---------- صوت الجهاز ---------- */
interface Bridge { callHandler?: (name: string, ...args: unknown[]) => Promise<unknown> }
const bridge = (): Bridge | undefined => (window as { flutter_inappwebview?: Bridge }).flutter_inappwebview
/** wait: لم نعرف بعد. none: لا يوجد صوت عربي. app: الصوت من تطبيق Flutter */
export interface Voices { state: 'wait' | 'ready' | 'none' | 'app'; list: SpeechSynthesisVoice[]; pick: string }
export const voices = createStore<Voices>({ state: 'wait', list: [], pick: '' })
const set = (x: Partial<Voices>): void => voices.set({ ...voices.get(), ...x })
export const pickVoice = (name: string): void => set({ pick: name })
function scan(): void {
  if (voices.get().state === 'app') return
  const all = window.speechSynthesis.getVoices(), list = all.filter(v => /^ar\b|^ar[-_]/i.test(v.lang))
  if (all.length) set({ state: list.length ? 'ready' : 'none', list })
}
export function initVoice(pick: string): void {
  set({ pick })
  web()
  // داخل Flutter: الجسر قد يجهز بعد تحميل الصفحة، فنسأله الآن وعند جهوزه
  const ask = (): void => { void bridge()?.callHandler?.('canSpeak').then(ok => { if (ok === true) set({ state: 'app' }) }, () => undefined) }
  ask(); addEventListener('flutterInAppWebViewPlatformReady', ask)
}
function web(): void {
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') { set({ state: 'none' }); return }
  scan(); window.speechSynthesis.addEventListener?.('voiceschanged', scan)
}
/** الصوت المختار، وإلا فصوت يعمل على الجهاز بلا إنترنت، ثم أي صوت عربي */
export function voice(): SpeechSynthesisVoice | undefined {
  const { list, pick } = voices.get(), local = list.filter(v => v.localService), use = navigator.onLine === false && local.length ? local : list
  return use.find(v => v.name === pick) ?? use.find(v => v.localService && /enhanced|premium|natural/i.test(v.name)) ?? use.find(v => v.localService) ?? use[0]
}
let current: SpeechSynthesisUtterance | null = null, timer = 0, job = 0
/** iPhone لا يسمح بالكلام إلا إن بدأ من ضغطة، فنفتحه بنطق فارغ وقت الضغط */
export function primeVoice(): void {
  if (voices.get().state === 'app' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return
  const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis.speak(u)
}
export function hush(): void {
  job++; clearTimeout(timer); current = null
  if (voices.get().state === 'app') void bridge()?.callHandler?.('stopSpeaking')
  else if ('speechSynthesis' in window) window.speechSynthesis.cancel()
}
/** يقول جملة ثم ينادي done. القيمة false تعني أن الجهاز لم يقدر على الكلام */
export function speak(text: string, rate: number, done: (ok: boolean) => void): void {
  const me = ++job, end = (ok: boolean): void => { if (me !== job) return; job++; clearTimeout(timer); current = null; done(ok) }
  if (voices.get().state === 'app') { bridge()!.callHandler!('speak', text, rate).then(x => end(x !== false && x != null), () => end(false)); return }
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') { end(false); return }
  const u = new SpeechSynthesisUtterance(text), v = voice(), synth = window.speechSynthesis
  if (v) u.voice = v
  u.lang = v?.lang.replace('_', '-') ?? 'ar-SA'; u.rate = rate
  // بعض المتصفحات لا ترسل حدث النهاية، فلا ننتظره أكثر من ضعف الوقت المتوقع
  u.onstart = () => { clearTimeout(timer); timer = window.setTimeout(() => { synth.cancel(); end(true) }, 4000 + (text.length * 180) / rate) }
  u.onend = () => end(true)
  u.onerror = e => { if (e.error !== 'canceled' && e.error !== 'interrupted') end(false) }
  timer = window.setTimeout(() => { synth.cancel(); end(false) }, 7000)
  current = u; synth.resume(); synth.speak(current)
}
