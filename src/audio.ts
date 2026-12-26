import { ar, COUNTS, SURAS, type Sura } from './data.ts'
import { setting } from './db.ts'
import { qc, setSetting } from './query.ts'
import { createStore, toast } from './ui.ts'
import { hush, initVoice, primeVoice, speak, wordParts } from './voice.ts'
/** التلاوات تأتي من الإنترنت من Quran Foundation. لا يُحفظ منها شيء على الجهاز إلا سورة طلب المستخدم حفظها */
/** id رقم القارئ في Quran Foundation. plain: قارئ ليس في واجهتها، فلا مواضع كلمات لتلاوته ولا يتلوّن مكان القراءة داخل الآية */
export interface Reciter { id: number; name: string; base: string; plain?: boolean }
const Q = 'https://verses.quran.com/', M = 'https://mirrors.quranicaudio.com/everyayah/'
export const RECITERS: Reciter[] = [
  { id: 6, name: 'محمود خليل الحصري', base: `${M}Husary_64kbps/` },
  { id: 12, name: 'الحصري، المصحف المعلّم', base: `${M}Husary_Muallim_128kbps/` },
  { id: 1001, name: 'أيمن سويد', base: `${M}Ayman_Sowaid_64kbps/`, plain: true },
  { id: 9, name: 'محمد صديق المنشاوي، مرتل', base: `${Q}Minshawi/Murattal/mp3/` },
  { id: 8, name: 'محمد صديق المنشاوي، مجوّد', base: `${Q}Minshawi/Mujawwad/mp3/` },
  { id: 2, name: 'عبد الباسط عبد الصمد، مرتل', base: `${Q}AbdulBaset/Murattal/mp3/` },
  { id: 1, name: 'عبد الباسط عبد الصمد، مجوّد', base: `${Q}AbdulBaset/Mujawwad/mp3/` },
  { id: 7, name: 'مشاري راشد العفاسي', base: `${Q}Alafasy/mp3/` },
  { id: 3, name: 'عبد الرحمن السديس', base: `${Q}Sudais/mp3/` },
  { id: 10, name: 'سعود الشريم', base: `${Q}Shuraym/mp3/` },
  { id: 4, name: 'أبو بكر الشاطري', base: `${Q}Shatri/mp3/` },
  { id: 5, name: 'هاني الرفاعي', base: `${Q}Rifai/mp3/` },
]
const p3 = (n: number): string => String(n).padStart(3, '0')
export const verseUrl = (r: Reciter, s: number, v: number): string => `${r.base}${p3(s)}${p3(v)}.mp3`
/** الملفات مرقّمة بترتيب الكلمة في الآية. لا نستعمل audio_url من الواجهة القديمة لأنها تعدّ علامات الوقف كلمات */
export const wordUrl = (s: number, v: number, w: number): string => `https://audio.qurancdn.com/wbw/${p3(s)}_${p3(v)}_${p3(w)}.mp3`
/** cut بداية الآية ونهايتها داخل ملف السورة، وwhole سورة كاملة بلا توقيت لآياتها، وكلاهما لغير حفص.
 * text جملة شرح يقولها صوت الجهاز. head أول مقطع لكلمة أو آية، ومنه يعمل زرا السابق والتالي في سماع الإعراب */
export interface Track { url: string; s: number; v: number; w?: number; basmala?: boolean; text?: string; head?: boolean; cut?: [number, number]; whole?: boolean }
/** ملفات الآية الأولى لا تبدأ بالبسملة، فتُسمع قبلها من ملف أول الفاتحة. الفاتحة بسملتها آية، والتوبة بلا بسملة */
export function verseTracks(r: Reciter, s: number, from: number, to: number): Track[] {
  const out: Track[] = from === 1 && s !== 1 && s !== 9 ? [{ url: verseUrl(r, 1, 1), s, v: 1, basmala: true }] : []
  for (let v = from; v <= to; v++) out.push({ url: verseUrl(r, s, v), s, v })
  return out
}
export const wordTracks = (s: number, v: number, count: number): Track[] => Array.from({ length: count }, (_, i) => ({ url: wordUrl(s, v, i + 1), s, v, w: i + 1 }))

/** كل كلمة بصوت القارئ، ثم إعرابها بصوت الجهاز. الكلمات القرآنية داخل الشرح من التسجيل أيضًا */
export const irabTracks = (sura: Sura, s: number, v: number, from: number, to: number): Track[] => Array.from({ length: to - from + 1 }, (_, i) => from + i).flatMap(w => [{ url: wordUrl(s, v, w), s, v, w, head: true }, ...wordParts(sura, s, v, w).map((p): Track => ('text' in p ? { url: '', text: p.text, s, v, w } : { url: wordUrl(s, ...p.word), s, v, w }))])

/** قارئ رواية أخرى، ما دام يُسمع */
let guest: (Reciter & { r: string }) | null = null, more: (() => void) | null = null
let reciter = RECITERS[0], el: HTMLAudioElement | null = null, ahead: HTMLAudioElement | null = null
let list: Track[] = [], at = 0, key = '', turn = 0, blob = '', repeat = false, rate = 1, talking = false, deaf = false, timing: Map<number, number[][]> | null = null
export async function initAudio(): Promise<void> { const id = await setting('reciter', 6); reciter = RECITERS.find(r => r.id === id) ?? RECITERS[0]; initVoice(await setting('voice', '')); changed() }

/* ---------- مواضع الكلمات داخل تلاوة الآية ---------- */
/** لكل آية: [أول كلمة، آخر كلمة، البداية، النهاية] بالميلي ثانية. بلا إنترنت لا يظهر تتبع الكلمات والصوت يعمل */
async function fetchTimings(id: number, s: number): Promise<Map<number, number[][]>> {
  const out = new Map<number, number[][]>(); let page: number | null = 1
  while (page) {
    const r: Response = await fetch(`https://api.quran.com/api/v4/recitations/${id}/by_chapter/${s}?fields=segments&per_page=50&page=${page}`)
    if (!r.ok) throw new Error(String(r.status))
    const j = (await r.json()) as { audio_files: { verse_key: string; segments?: (string | number)[][] }[]; pagination?: { next_page: number | null } }
    for (const f of j.audio_files) out.set(+f.verse_key.split(':')[1], (f.segments ?? []).filter(x => x.length >= 4).map(x => [+x[0] + 1, +x[1], +x[2], +x[3]]))
    page = j.pagination?.next_page ?? null
  }
  return out
}
export const getTimings = (id: number, s: number): Promise<Map<number, number[][]>> => qc.fetchQuery({ queryKey: ['timings', id, s], queryFn: () => fetchTimings(id, s) })
export const wordAt = (seg: number[][] | undefined, ms: number): [number, number] | null => { const x = seg?.find(g => ms >= g[2] && ms <= g[3]); return x ? [x[0], x[1]] : null }

/* ---------- التشغيل ---------- */
/** ما تعرضه الأزرار والمشغّل */
export interface Playing { key: string; track: Track | null; on: boolean; repeat: boolean; rate: number; prev: boolean; next: boolean; reciter: Reciter; guest: string }
const irabMode = (): boolean => key.startsWith('i')
/** موضع المقطع التالي أو السابق. في سماع الإعراب ننتقل كلمة كلمة لا جملة جملة */
function near(d: number): number {
  let n = at + d
  if (irabMode()) { if (d < 0) while (n > 0 && !list[n]?.head) n--; else while (n < list.length && !list[n]?.head) n++; if (d < 0 && !list[at]?.head) { n--; while (n > 0 && !list[n]?.head) n-- } }
  return n >= 0 && n < list.length ? n : -1
}
const snap = (): Playing => ({ key, track: list[at] ?? null, on: talking || (!!el && !el.paused), repeat, rate, prev: near(-1) >= 0, next: near(1) >= 0 || !!more, reciter: guest ?? reciter, guest: guest?.r ?? '' })
export const player = createStore<Playing>(snap())
/** المشغّل الصغير يظهر للتلاوات ولسماع الإعراب، لا لكلمة واحدة */
export const showsBar = (p: Playing): boolean => !!p.track && (!p.track.w || p.key.startsWith('i'))
const changed = (): void => player.set(snap())
const clearMarks = (c: string): void => document.querySelectorAll(`.${c}`).forEach(x => x.classList.remove(c))
let said = ''
const smooth = (): ScrollBehavior => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
function say(t: Track, a: number, b: number): void {
  const id = `${t.s}:${t.v}:${a}:${b}`; if (id === said) return
  said = id; clearMarks('say')
  if (!a) return
  document.querySelectorAll(`p[data-ref="${t.s}:${t.v}"]`).forEach(p => p.querySelectorAll('.w').forEach((w, i) => { if (i + 1 >= a && i + 1 <= b) w.classList.add('say') }))
  document.querySelectorAll(`.vw[data-ref="${t.s}:${t.v}:${a}"]`).forEach(x => { x.classList.add('say'); if (t.w) x.scrollIntoView({ block: 'center', behavior: smooth() }) })
}
function follow(me: number): void {
  if (me !== turn || !el) return
  const t = list[at]
  if (t && !t.w && !t.basmala && timing) { const g = wordAt(timing.get(t.v), el.currentTime * 1000); if (g) say(t, g[0], g[1]) }
  if (!el.paused) requestAnimationFrame(() => follow(me))
}
/** ملف السورة يمضي وحده، ونحن نتتبع الآية المسموعة فيه */
function cross(): void {
  const t = list[at], n = list[at + 1]; if (!t?.cut || !el || el.seeking || el.paused) return
  const ms = el.currentTime * 1000; if (ms < t.cut[1] || ms > t.cut[1] + 3000) return
  if (repeat) el.currentTime = t.cut[0] / 1000; else if (n?.url === t.url) mark(n, ++at)
}
function sound(): HTMLAudioElement {
  if (el) return el
  el = new Audio(); el.preload = 'auto'
  el.addEventListener('ended', () => { if (talking || !list.length) return; if (repeat && !list[at]?.basmala && list[at] && !list[at].w) void load(at); else if (at + 1 < list.length && !list[at]?.cut) void load(at + 1); else if (more) more(); else stop() })
  el.addEventListener('timeupdate', cross)
  el.addEventListener('play', () => { changed(); follow(turn) })
  el.addEventListener('pause', changed)
  return el
}
const fail = (): void => { stop(); toast(navigator.onLine === false ? 'التلاوة تحتاج إلى إنترنت. احفظ صوت السورة وأنت متصل لتسمعها بلا إنترنت.' : 'لم يصل الصوت من مصدره. تأكد من الإنترنت، أو جرّب قارئًا آخر.') }
/** في المصدر كلمات قليلة بلا ملف صوت، فنتجاوزها. فشل كلمتين متتاليتين يعني أن الشبكة هي المشكلة */
let missed = -9
const broken = (): void => {
  if (irabMode()) {
    // الشرح يعمل بلا إنترنت، فنكمله وحده وننبّه مرة واحدة
    if (!deaf) { deaf = true; toast(navigator.onLine === false ? 'صوت القارئ يحتاج إلى إنترنت، فتسمع الشرح وحده.' : 'صوت القارئ لم يصل، فتسمع الشرح وحده.') }
    if (at + 1 < list.length) void load(at + 1); else stop()
    return
  }
  if (!list[at]?.w || navigator.onLine === false || missed === at - 1) { fail(); return }
  missed = at
  if (at + 1 < list.length) void load(at + 1); else { stop(); toast('ملف صوت هذه الكلمة غير متاح في المصدر. اسمعها من الآية كاملة.') }
}
/** ماذا نفعل حين لا يقدر الجهاز على الكلام بالعربية */
let mute = (): void => undefined
export const onMute = (f: () => void): void => { mute = f }
/** يبرز الآية والكلمة المسموعة على الشاشة ويحدّث المشغّل */
function mark(t: Track, i: number): void {
  const old = document.querySelector('.playing')
  said = ''; clearMarks('say')
  if (t.w) say(t, t.w, t.w)
  const box = guest || t.basmala || (t.w && !key.startsWith('is')) ? null : document.querySelector(`.reader[data-s="${t.s}"] #v${t.v}`)
  if (box !== old) clearMarks('playing')
  if (box && box !== old) { box.classList.add('playing'); if (list.length > 1 && !document.querySelector('.sheet')) box.scrollIntoView({ block: 'center', behavior: smooth() }) }
  changed(); if (!t.text || !i) describe(t)
}
/** يجهّز ملف الصوت التالي قبل وقته، فلا ينقطع السماع */
function warm(i: number): void { const next = list.slice(i + 1, i + 6).find(x => x.url); if (next && ahead?.src !== next.url) { ahead ??= new Audio(); ahead.preload = 'auto'; ahead.src = next.url } }
async function load(i: number): Promise<void> {
  const me = ++turn, a = sound(), t = list[i]; at = i
  if (talking) { talking = false; hush() }
  if (t.text) {
    a.onerror = null; a.pause(); talking = true; mark(t, i); warm(i)
    speak(t.text, rate, ok => {
      if (me !== turn) return
      talking = false
      if (!ok) { stop(); mute() } else if (at + 1 < list.length) void load(at + 1); else stop()
    })
    return
  }
  a.muted = false
  if (t.cut || t.whole) {
    a.onerror = () => { if (me === turn) broken() }
    if (a.src !== t.url || a.error) a.src = t.url
    const seek = (): void => { if (me === turn) a.currentTime = (t.cut?.[0] ?? 0) / 1000 }
    if (a.readyState) seek(); else a.addEventListener('loadedmetadata', seek, { once: true })
    a.defaultPlaybackRate = rate; a.playbackRate = rate; mark(t, i)
    try { await a.play() } catch (e) { if (me === turn && (e as Error).name === 'NotAllowedError') changed(); else if (me === turn && (e as Error).name !== 'AbortError') broken() }
    return
  }
  let src = t.url
  if (!t.w) { const hit = await cached(t.url); if (me !== turn) return; if (hit) src = URL.createObjectURL(hit) }
  if (blob) URL.revokeObjectURL(blob)
  blob = src.startsWith('blob:') ? src : ''
  a.onerror = () => { if (me === turn) broken() }
  a.src = src; a.defaultPlaybackRate = rate; a.playbackRate = rate
  mark(t, i)
  if (!blob) warm(i)
  try { await a.play() } catch (e) { if (me === turn && (e as Error).name === 'NotAllowedError') changed(); else if (me === turn && (e as Error).name !== 'AbortError') broken() }
}
export function play(tracks: Track[], id: string): void {
  if (!tracks.length) return
  guest = null; more = null; list = tracks; key = id; repeat = false; missed = -9; deaf = false; timing = null
  const s = tracks[0].s
  if (!tracks[0].w && !reciter.plain && !id.startsWith('p') && navigator.onLine !== false) getTimings(reciter.id, s).then(t => { if (key === id && list[0]?.s === s) timing = t }, () => undefined)
  void load(0)
}
export function stop(): void { turn++; guest = null; more = null; if (talking) hush(); talking = false; list = []; key = ''; said = ''; timing = null; if (el) { el.onerror = null; el.muted = false; el.pause(); el.removeAttribute('src') } if (blob) { URL.revokeObjectURL(blob); blob = '' } clearMarks('say'); clearMarks('playing'); changed() }
export const toggle = (): void => {
  // إيقاف الكلام المؤقت لا يعمل على كل الهواتف، فنسكته ونعيد الجملة عند المتابعة
  if (list[at]?.text) { if (talking) { turn++; talking = false; hush(); changed() } else void load(at); return }
  if (!el) return; if (el.paused) void el.play().catch(fail); else el.pause() }
export const jump = (d: number): void => { const n = near(d); if (n >= 0) void load(n); else if (d > 0) more?.() }
export const playVerse = (s: number, v: number): void => play([{ url: verseUrl(reciter, s, v), s, v }], `v${s}:${v}`)
export const playFrom = (s: number, v: number): void => play(verseTracks(reciter, s, v, COUNTS[s - 1]), `s${s}:${v}`)
/** من آية في صفحة المصحف إلى آخر القرآن، حتى يوقفه المستخدم */
const tracksOn = (r: Reciter, s: number, v: number): Track[] => Array.from({ length: 115 - s }, (_, i) => s + i).flatMap(n => verseTracks(r, n, n === s ? v : 1, COUNTS[n - 1]))
export const playOn = (s: number, v: number): void => play(tracksOn(reciter, s, v), `p${s}:${v}`)
/** بداية كل آية داخل ملف السورة. لا نقبل توقيتًا لا يطابق عدد آيات السورة في هذه الرواية */
async function suraStarts(read: number, s: number, count: number): Promise<number[]> {
  const q = `surah=${s}&read=${read}`, get = async (u: string): Promise<{ ayah: number; start_time: number }[]> => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json() }
  const all = await get(`https://www.mp3quran.net/api/v3/ayat_timing?${q}`).catch(() => get(`./timing?${q}`)), out: number[] = []
  for (const x of all) if (x.ayah > 0) out[x.ayah - 1] = x.start_time
  out[0] ??= 0
  if (out.length !== count) throw new Error('count'); for (let i = 1; i < count; i++) if (!(out[i] > out[i - 1])) throw new Error('order')
  return out
}
export interface Guest { r: string; id: string; name: string; base: string; read?: number }
/** تلاوة رواية غير حفص، من آية إلى آخر القرآن. الأرقام أرقام الرواية نفسها */
export function playGuest(g: Guest, s: number, v: number, count: (s: number) => number): void {
  const a = sound(), url = `${g.base}${p3(s)}.mp3`; stop(); const me = turn
  // iPhone لا يسمح بالصوت إلا داخل الضغطة نفسها، فنبدأ الملف صامتًا ثم ننتقل إلى الآية حين يصل توقيتها
  a.muted = true; a.src = url; void a.play().catch(() => undefined)
  guest = { id: 0, name: g.name, base: g.base, r: g.r }; key = `p${s}:${v}@${g.r}`; changed()
  const sura = async (n: number, from: number): Promise<void> => {
    const now = turn, u = `${g.base}${p3(n)}.mp3`, total = count(n), t = g.read ? await qc.fetchQuery({ queryKey: ['starts', g.read, n], queryFn: () => suraStarts(g.read!, n, total) }).catch(() => undefined) : undefined
    if (turn !== now) return
    if (g.read && !t && from > 1) toast('لا توقيت لآيات هذه السورة مع هذا القارئ، فتسمعها من أولها.')
    list = t ? Array.from({ length: total - from + 1 }, (_, i) => from + i).map(x => ({ url: u, s: n, v: x, cut: [x === 1 ? 0 : t[x - 1], x < total ? t[x] : Infinity] })) : [{ url: u, s: n, v: 1, whole: true }]
    repeat = false; missed = -9; more = n < 114 ? () => void sura(n + 1, 1) : null; void load(0)
  }
  if (me === turn) void sura(s, v)
}
export const playWord = (s: number, v: number, w: number): void => play([{ url: wordUrl(s, v, w), s, v, w }], `w${s}:${v}:${w}`)
export const playWords = (s: number, v: number, n: number): void => play(wordTracks(s, v, n), `ww${s}:${v}`)
/** سماع الإعراب: كلمة، أو آية كاملة، أو من آية إلى آخر السورة مع تلاوة كل آية قبل إعرابها */
export function playIrab(sura: Sura, s: number, v: number, w = 0, rest = false): void {
  primeVoice()
  if (!rest) { play(w ? irabTracks(sura, s, v, w, w) : irabTracks(sura, s, v, 1, sura[v - 1].length), w ? `iw${s}:${v}:${w}` : `iv${s}:${v}`); return }
  play(verseTracks(reciter, s, v, COUNTS[s - 1]).flatMap(t => (t.basmala ? [{ ...t, head: true }] : [{ ...t, head: true }, ...irabTracks(sura, s, t.v, 1, sura[t.v - 1].length)])), `is${s}`)
}
export const setRepeat = (v: boolean): void => { repeat = v; changed() }
export const setRate = (v: number): void => { rate = v; if (el) { el.defaultPlaybackRate = v; el.playbackRate = v } changed() }
export function setReciter(id: number): void {
  reciter = RECITERS.find(r => r.id === id) ?? RECITERS[0]; setSetting('reciter', reciter.id)
  if (guest) { changed(); return }
  if (irabMode()) { for (const t of list) if (!t.w) t.url = verseUrl(reciter, t.s, t.basmala ? 1 : t.v); if (list[0]?.basmala) list[0].url = verseUrl(reciter, 1, 1); timing = null; changed(); return }
  if (list.length && !list[at].w) { const { s, v } = list[at], k = key; if (k.startsWith('s')) play(verseTracks(reciter, s, v, COUNTS[s - 1]), k); else if (k.startsWith('p')) play(tracksOn(reciter, s, v), k); else playVerse(s, v) } else changed()
}
function describe(t: Track): void {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
  navigator.mediaSession.metadata = new MediaMetadata({ title: t.whole ? SURAS[t.s - 1] : `${SURAS[t.s - 1]} ${ar(t.v)}`, artist: irabMode() ? 'سماع الإعراب' : t.w ? 'كلمة كلمة' : (guest ?? reciter).name, album: 'إعراب' })
  const on = (n: MediaSessionAction, f: () => void): void => { try { navigator.mediaSession.setActionHandler(n, f) } catch { /* غير مدعوم هنا */ } }
  on('play', toggle); on('pause', toggle); on('previoustrack', () => jump(-1)); on('nexttrack', () => jump(1)); on('stop', stop)
}
/* ---------- حفظ صوت سورة على الجهاز ---------- */
const STORE = 'audio-v1'
export const canSave = (): boolean => 'caches' in window && !window.__IRAB__
async function cached(url: string): Promise<Blob | null> {
  if (!canSave()) return null
  try { const r = await (await caches.open(STORE)).match(url); return r ? await r.blob() : null } catch { return null }
}
const suraUrls = (r: Reciter, s: number): string[] => [...new Set(verseTracks(r, s, 1, COUNTS[s - 1]).map(t => t.url))]
export async function isSaved(r: Reciter, s: number): Promise<boolean> {
  if (!canSave()) return false
  try { const c = await caches.open(STORE), have = new Set((await c.keys()).map(k => k.url)); return suraUrls(r, s).every(u => have.has(u)) } catch { return false }
}
/** ينزّل ما ينقص من السورة، ٤ ملفات معًا. الملف التالف أو الناقص لا يُحفظ */
export async function saveSura(r: Reciter, s: number, tick: (done: number, total: number) => void, stopped: () => boolean): Promise<void> {
  const c = await caches.open(STORE), have = new Set((await c.keys()).map(k => k.url)), urls = suraUrls(r, s), todo = urls.filter(u => !have.has(u))
  let done = urls.length - todo.length; tick(done, urls.length)
  const run = async (): Promise<void> => {
    for (let u = todo.shift(); u && !stopped(); u = todo.shift()) {
      const x = await fetch(u); if (!x.ok) throw new Error(String(x.status))
      const b = await x.blob(); if (!b.size) throw new Error('empty')
      await c.put(u, new Response(b, { headers: { 'Content-Type': 'audio/mpeg' } })); tick(++done, urls.length)
    }
  }
  // ننتظر ما بدأ تنزيله حتى لو فشل ملف، فلا يضيع ما وصل
  const bad = (await Promise.allSettled([run(), run(), run(), run()])).find(x => x.status === 'rejected')
  if (bad) throw (bad as PromiseRejectedResult).reason
}
export async function savedList(): Promise<{ r: Reciter; s: number; n: number; mb: number }[]> {
  if (!canSave()) return []
  const c = await caches.open(STORE), m = new Map<string, { r: Reciter; s: number; n: number; mb: number }>()
  for (const k of await c.keys()) {
    const r = RECITERS.find(x => k.url.startsWith(x.base)); if (!r) continue
    const s = +k.url.slice(r.base.length, r.base.length + 3), id = `${r.id}:${s}`, b = await (await c.match(k))!.blob()
    const o = m.get(id) ?? { r, s, n: 0, mb: 0 }; o.n++; o.mb += b.size / 1048576; m.set(id, o)
  }
  // ملف البسملة وحده (1:1) محفوظ مع سور أخرى، فلا يُعرض كسورة
  return [...m.values()].filter(o => !(o.s === 1 && o.n < 7)).sort((a, b) => a.r.id - b.r.id || a.s - b.s)
}
export async function dropSaved(r: Reciter, s: number): Promise<void> {
  const c = await caches.open(STORE), others = (await savedList()).some(o => o.r.id === r.id && o.s !== s)
  for (const u of suraUrls(r, s)) if (!(u === verseUrl(r, 1, 1) && others)) await c.delete(u)
}
/* ---------- صوتا الصح والخطأ في التمارين ---------- */
let ctx: AudioContext | null = null
export async function tone(good: boolean): Promise<void> {
  if (typeof AudioContext === 'undefined' || !(await setting('tones', true))) return
  try {
    ctx ??= new AudioContext(); if (ctx.state === 'suspended') await ctx.resume()
    ;(good ? [523, 784] : [294, 247]).forEach((f, i) => {
      const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * 0.13
      o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28)
      o.connect(g).connect(ctx!.destination); o.start(t); o.stop(t + 0.3)
    })
  } catch { /* بلا صوت */ }
}
