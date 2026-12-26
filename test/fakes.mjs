import { readFileSync } from 'node:fs'
/** صوت وهمي يسجّل ما طُلب تشغيله، ومخزن Cache وهمي، وشبكة يمكن قطعها */
export function fakes(w, net, IRAB, PAGES) {
  net.online = true; net.asked = []; net.store = new Map()
  const played = []; w.__audios = []
  class FakeAudio extends w.EventTarget {
    constructor() { super(); this.paused = true; this.currentTime = 0; this.src = ''; w.__audios.push(this) }
    removeAttribute() { this.src = '' }
    async play() { if ((!this.src.startsWith('blob:') && !net.online) || net.bad?.(this.src)) { this.onerror?.(); return } this.paused = false; played.push(this.src); this.dispatchEvent(new w.Event('play')) }
    pause() { if (!this.paused) { this.paused = true; this.dispatchEvent(new w.Event('pause')) } }
    end() { this.paused = true; this.dispatchEvent(new w.Event('ended')) }
  }
  w.Audio = FakeAudio
  const store = net.store, key = r => (typeof r === 'string' ? r : r.url)
  const c = { match: async r => store.get(key(r))?.clone(), put: async (r, x) => { store.set(key(r), x) }, keys: async () => [...store.keys()].map(url => ({ url })), delete: async r => store.delete(key(r)) }
  w.caches = { open: async () => c }; w.Response = Response
  // صوت الجهاز: net.voices لغات الأصوات المتاحة، وبدونها لا يوجد صوت عربي
  w.__said = []
  w.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.volume = 1 } }
  w.speechSynthesis = { getVoices: () => (net.voices ?? ['en-US']).map(lang => ({ name: 'V ' + lang, lang, localService: true })), addEventListener() {}, resume() {}, cancel() { w.__now = null }, speak(u) { if (!u.volume) return; w.__said.push(u.text); w.__now = u; u.onstart?.() } }
  let n = 0; w.URL.createObjectURL = () => `blob:${++n}`; w.URL.revokeObjectURL = () => {}
  Object.defineProperty(w.navigator, 'onLine', { get: () => net.online })
  w.fetch = async u => {
    if (u === './irab.json') return { ok: true, json: async () => IRAB }
    if (u === './pages.json') return { ok: true, json: async () => PAGES.glyph }
    if (u === './r/hafs.json') return { ok: true, json: async () => PAGES.text }
    const pack = /^\.\/r\/(\w+)\.json\?/.exec(u); if (pack) { if (!net.online) throw new TypeError('offline'); return new Response(readFileSync(new URL(`../public/r/${pack[1]}.json`, import.meta.url))) }
    if (/ayat_timing|^\.\/timing/.test(u)) { net.asked.push(u); const t = net.timing?.(u); return t ? Response.json(t) : new Response('', { status: 404 }) }
    if (u === './tafsir.json') return { ok: true, json: async () => net.tafsir }
    if (u.includes('api.quran.com')) { if (!net.online) throw new TypeError('offline'); return Response.json(net.api ? net.api(u) : { audio_files: [], pagination: { next_page: null } }) }
    net.asked.push(u); if (!net.online) throw new TypeError('offline')
    return net.bad?.(u) ? new Response('', { status: 404 }) : new Response(new Uint8Array(1000))
  }
  return played
}
