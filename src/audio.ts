import { ar, COUNTS, SURAS, type Sura } from './data.ts'
import { setting } from './db.ts'
import { qc, setSetting } from './query.ts'
import { createStore, toast } from './ui.ts'
import { hush, initVoice, primeVoice, speak, wordParts } from './voice.ts'
/** التلاوات تأتي من الإنترنت من Quran Foundation. لا يُحفظ منها شيء على الجهاز إلا سورة طلب المستخدم حفظها */
/** id رقم القارئ في Quran Foundation. plain: بلا مواضع كلمات لتلاوته فلا يتلوّن مكان القراءة داخل الآية. read: رقم القارئ في توقيت الآيات عند MP3Quran لمن تُحفظ تلاوته ملفًا واحدًا لكل سورة */
export interface Reciter { id: number; name: string; base: string; plain?: boolean; read?: number }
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
  { id: 1002, name: 'وديع اليمني', base: 'https://cdn.mp3quran.net/audio/wadee-yamani/r1/', plain: true, read: 219 },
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

/** يجد رقم الآية الموافق للحظة ms داخل مقاطع توقيت السورة */
export function findCutTrack(cuts: [number, number][], ms: number): number {
  const i = cuts.findIndex(([a, b]) => ms >= a && ms < b)
  if (i >= 0) return i
  return cuts.length && ms >= cuts[cuts.length - 1][0] ? cuts.length - 1 : -1
}

/** قارئ رواية أخرى، ما دام يُسمع */
let guest: (Reciter & { r: string }) | null = null, more: (() => void) | null = null
let reciter = RECITERS[0], el: HTMLAudioElement | null = null, ahead: HTMLAudioElement | null = null
let list: Track[] = [], at = 0, key = '', turn = 0, blob = '', guestUrl = '', repeat = false, repeatCount = 0, repeatLeft = 0
let range: { s: number; from: number; to: number } | null = null, sleepUntil = 0, sleepSura = false, sleepTimer = 0
let rate = 1, talking = false, deaf = false, timing: Map<number, number[][]> | null = null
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

/* ---------- إبقاء الشاشة مضاءة أثناء التلاوة ---------- */
interface WakeLockHandle { release(): Promise<void> }
let wake: WakeLockHandle | null = null
function syncWake(on: boolean): void {
  const nav = typeof navigator !== 'undefined' ? (navigator as { wakeLock?: { request(t: 'screen'): Promise<WakeLockHandle> } }) : undefined
  if (!on) { if (wake) { const w = wake; wake = null; void w.release().catch(() => undefined) } return }
  if (wake || !nav?.wakeLock?.request || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return
  void nav.wakeLock.request('screen').then(w => {
    if (!(talking || (el && !el.paused))) { void w.release().catch(() => undefined); return }
    wake = w
  }, () => undefined)
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (talking || (el && !el.paused))) syncWake(true) })
}

/* ---------- التشغيل ---------- */
/** ما تعرضه الأزرار والمشغّل */
export interface Playing { key: string; track: Track | null; on: boolean; repeat: boolean; repeatCount: number; range: { s: number; from: number; to: number } | null; sleepUntil: number; sleepSura: boolean; rate: number; prev: boolean; next: boolean; reciter: Reciter; guest: string }
export const progress = createStore<{ cur: number; dur: number }>({ cur: 0, dur: 0 })
const isSoloCut = (i: number): boolean => {
  const t = list[i]; if (!t?.cut) return false
  const prev = list[i - 1], next = list[i + 1]
  return !(prev?.url === t.url && prev.cut) && !(next?.url === t.url && next.cut)
}
const syncProg = (): void => {
  if (!el) return
  const t = list[at]
  if (isSoloCut(at) && t?.cut) {
    const start = t.cut[0] / 1000
    const end = Number.isFinite(t.cut[1]) ? t.cut[1] / 1000 : (Number.isFinite(el.duration) ? el.duration : 0)
    const dur = Math.max(0, end - start)
    progress.set({ cur: Math.max(0, Math.min(dur, (el.currentTime || 0) - start)), dur })
    return
  }
  progress.set({ cur: el.currentTime || 0, dur: Number.isFinite(el.duration) ? el.duration : 0 })
}
const irabMode = (): boolean => key.startsWith('i')
/** موضع المقطع التالي أو السابق. في سماع الإعراب ننتقل كلمة كلمة لا جملة جملة */
function near(d: number): number {
  let n = at + d
  if (irabMode()) { if (d < 0) while (n > 0 && !list[n]?.head) n--; else while (n < list.length && !list[n]?.head) n++; if (d < 0 && !list[at]?.head) { n--; while (n > 0 && !list[n]?.head) n-- } }
  return n >= 0 && n < list.length ? n : -1
}
const snap = (): Playing => ({ key, track: list[at] ?? null, on: talking || (!!el && !el.paused), repeat, repeatCount, range, sleepUntil, sleepSura, rate, prev: near(-1) >= 0, next: near(1) >= 0 || !!more, reciter: guest ?? reciter, guest: guest?.r ?? '' })
export const player = createStore<Playing>(snap())
/** المشغّل الصغير يظهر للتلاوات ولسماع الإعراب، لا لكلمة واحدة */
export const showsBar = (p: Playing): boolean => !!p.track && (!p.track.w || p.key.startsWith('i'))
const changed = (): void => { const s = snap(); player.set(s); syncWake(s.on) }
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
/** ملف السورة يمضي وحده، ونحن نتتبع الآية المسموعة فيه حتى بعد توقف الشاشة أو التقديم */
function cross(fromSeek = false): void {
  syncProg()
  const t = list[at]; if (!t?.cut || !el || (!fromSeek && el.seeking)) return
  const ms = el.currentTime * 1000
  const sameFileNext = list[at + 1]?.url === t.url && !!list[at + 1]?.cut
  if (!fromSeek && !el.paused && ms >= t.cut[1]) {
    if (repeat && !range) {
      if (repeatCount === 0 || repeatLeft > 1) { if (repeatCount > 0) repeatLeft--; el.currentTime = t.cut[0] / 1000; return }
      repeatLeft = repeatCount
    } else if (range && at === list.length - 1) {
      if (repeatCount === 0 || repeatLeft > 1) { if (repeatCount > 0) repeatLeft--; at = 0; el.currentTime = (list[0].cut?.[0] ?? 0) / 1000; mark(list[0], 0); return }
      stop(); return
    }
    if (!sameFileNext) {
      if (at + 1 < list.length) void load(at + 1)
      else nextSura()
      return
    }
  }
  let lo = at, hi = at
  while (lo > 0 && list[lo - 1].url === t.url && list[lo - 1].cut) lo--
  while (hi + 1 < list.length && list[hi + 1].url === t.url && list[hi + 1].cut) hi++
  if (hi === lo) return
  const indices: number[] = [], cuts: [number, number][] = []
  for (let i = lo; i <= hi; i++) { indices.push(i); cuts.push(list[i].cut!) }
  const hit = findCutTrack(cuts, ms)
  if (hit >= 0) { const idx = indices[hit]; if (idx !== at) { at = idx; mark(list[idx], idx) } }
}
function nextSura(): void {
  if (sleepSura) { stop(); toast('توقفت التلاوة بعد نهاية السورة'); return }
  if (more) more(); else stop()
}
function sound(): HTMLAudioElement {
  if (el) return el
  el = new Audio(); el.preload = 'auto'
  el.addEventListener('ended', () => {
    if (talking || !list.length) return
    const cur = list[at]
    if (repeat && !range && !cur?.basmala && cur && !cur.w && !cur.cut) {
      if (repeatCount === 0 || repeatLeft > 1) { if (repeatCount > 0) repeatLeft--; void load(at); return }
      repeatLeft = repeatCount
    }
    if (at + 1 < list.length && !(cur?.cut && list[at + 1]?.url === cur.url && list[at + 1]?.cut)) { void load(at + 1); return }
    if (range) {
      if (repeatCount === 0 || repeatLeft > 1) { if (repeatCount > 0) repeatLeft--; void load(0); return }
      stop(); return
    }
    nextSura()
  })
  el.addEventListener('timeupdate', () => cross(false))
  el.addEventListener('seeked', () => cross(true))
  el.addEventListener('loadedmetadata', syncProg)
  el.addEventListener('durationchange', syncProg)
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
  const box = guest || t.basmala || t.whole || (t.w && !key.startsWith('is')) ? null : document.querySelector(`.reader[data-s="${t.s}"] #v${t.v}`)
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
  if (t.cut || t.whole) {
    let src = t.url
    if (guestUrl !== t.url) {
      const hit = await cached(t.url); if (me !== turn) return
      if (blob) { URL.revokeObjectURL(blob); blob = '' }
      if (hit) { blob = URL.createObjectURL(hit); src = blob }
      guestUrl = t.url
    } else if (blob) src = blob
    a.onerror = () => { if (me === turn) broken() }
    const srcChanged = a.src !== src || !!a.error
    if (srcChanged) a.src = src
    const needMeta = !a.readyState || srcChanged
    a.muted = !!(t.cut && t.cut[0] > 0 && needMeta)
    const seek = (): void => { if (me === turn) { a.currentTime = (t.cut?.[0] ?? 0) / 1000; a.muted = false; syncProg() } }
    if (!needMeta) seek(); else a.addEventListener('loadedmetadata', seek, { once: true })
    a.defaultPlaybackRate = rate; a.playbackRate = rate; mark(t, i)
    try { await a.play() } catch (e) { if (me === turn && (e as Error).name === 'NotAllowedError') changed(); else if (me === turn && (e as Error).name !== 'AbortError') broken() }
    return
  }
  a.muted = false
  guestUrl = ''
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
  guest = null; more = null; guestUrl = ''; list = tracks; key = id; repeat = false; repeatLeft = 0; range = null; missed = -9; deaf = false; timing = null
  const s = tracks[0].s
  if (!tracks[0].w && !reciter.plain && !id.startsWith('p') && navigator.onLine !== false) getTimings(reciter.id, s).then(t => { if (key === id && list[0]?.s === s) timing = t }, () => undefined)
  void load(0)
}
export function stop(): void {
  turn++; guest = null; more = null; guestUrl = ''; range = null
  clearTimeout(sleepTimer); sleepTimer = 0; sleepUntil = 0; sleepSura = false
  if (talking) hush(); talking = false; list = []; key = ''; said = ''; timing = null
  if (el) { el.onerror = null; el.muted = false; el.pause(); el.removeAttribute('src') }
  if (blob) { URL.revokeObjectURL(blob); blob = '' }
  progress.set({ cur: 0, dur: 0 })
  clearMarks('say'); clearMarks('playing'); changed()
}
export const toggle = (): void => {
  // إيقاف الكلام المؤقت لا يعمل على كل الهواتف، فنسكته ونعيد الجملة عند المتابعة
  if (list[at]?.text) { if (talking) { turn++; talking = false; hush(); changed() } else void load(at); return }
  if (!el) return
  if (el.paused) void el.play().catch(e => { const n = (e as Error).name; if (n !== 'AbortError' && n !== 'NotAllowedError') fail(); else changed() })
  else el.pause()
}
export const jump = (d: number): void => { const n = near(d); if (n >= 0) void load(n); else if (d > 0) nextSura() }
export const seekTo = (sec: number): void => {
  if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return
  const t = list[at]
  if (isSoloCut(at) && t?.cut) {
    const start = t.cut[0] / 1000
    const end = Number.isFinite(t.cut[1]) ? t.cut[1] / 1000 : el.duration
    const dur = Math.max(0, end - start)
    el.currentTime = start + Math.min(Math.max(0, sec), dur)
  } else {
    el.currentTime = Math.min(Math.max(0, sec), el.duration)
  }
  syncProg(); cross(true)
}
const timedFromTracks = (u: string, s: number, v: number, t?: SuraTiming): Track[] => {
  const total = COUNTS[s - 1]
  return t ? Array.from({ length: total - v + 1 }, (_, i) => v + i).map(x => ({ url: u, s, v: x, cut: [x === 1 && v === 1 ? 0 : t.starts[x - 1], x < total ? t.starts[x] : Infinity] })) : [{ url: u, s, v: 1, whole: true }]
}
interface TimedOpts { from?: number; range?: { s: number; from: number; to: number }; next?: () => void }
async function loadTimedHafs(me: number, r: Reciter, s: number, id: string, build: (u: string, t?: SuraTiming) => Track[], opts?: TimedOpts): Promise<void> {
  const u = guestAudioUrl(r.base, s), total = COUNTS[s - 1]
  const t = await qc.fetchQuery({ queryKey: ['starts', r.read, s], queryFn: () => suraTimings(r.read!, s, total) }).catch(() => undefined)
  if (turn !== me) return
  if (!t && (opts?.from ?? 1) > 1 && navigator.onLine !== false && !id.startsWith('i')) toast('لا توقيت لآيات هذه السورة مع هذا القارئ، فتسمعها من أولها.')
  list = build(u, t)
  if (!opts?.range) { repeat = false; repeatLeft = 0; range = null }
  missed = -9; deaf = false; timing = null; more = opts?.next ?? null
  void load(0)
}
function playTimedHafs(s: number, id: string, build: (u: string, t?: SuraTiming) => Track[], opts?: TimedOpts): void {
  const a = sound(), r = reciter, u = guestAudioUrl(r.base, s); stop(); const me = turn
  // iPhone لا يسمح بالصوت إلا داخل الضغطة نفسها، فنبدأ الملف صامتًا ثم ننتقل إلى الآية حين يصل توقيتها
  a.muted = true; a.src = u; void a.play().catch(() => undefined)
  key = id
  if (opts?.range) { range = opts.range; repeat = true; repeatLeft = repeatCount }
  changed()
  void loadTimedHafs(me, r, s, id, build, opts)
}
function continueTimedHafs(r: Reciter, s: number): void {
  if (turn === 0 || reciter.id !== r.id || !r.read) return
  const id = `p${s}:1`, me = ++turn
  key = id; changed()
  void loadTimedHafs(me, r, s, id, (u, t) => timedFromTracks(u, s, 1, t), { next: s < 114 ? () => continueTimedHafs(r, s + 1) : undefined })
}
export const playVerse = (s: number, v: number): void => {
  if (reciter.read) {
    playTimedHafs(s, `v${s}:${v}`, (u, t) => t ? [{ url: u, s, v, cut: [t.starts[v - 1], v < COUNTS[s - 1] ? t.ends[v - 1] : Infinity] }] : [{ url: u, s, v: 1, whole: true }], { from: v })
    return
  }
  play([{ url: verseUrl(reciter, s, v), s, v }], `v${s}:${v}`)
}
export const playFrom = (s: number, v: number): void => {
  if (reciter.read) { playTimedHafs(s, `s${s}:${v}`, (u, t) => timedFromTracks(u, s, v, t), { from: v }); return }
  play(verseTracks(reciter, s, v, COUNTS[s - 1]), `s${s}:${v}`)
}
export function playRange(s: number, from: number, to: number): void {
  const max = COUNTS[s - 1] ?? 1
  const a = Math.max(1, Math.min(from, max)), b = Math.max(a, Math.min(to, max))
  if (reciter.read) {
    playTimedHafs(s, `s${s}:${a}`, (u, t) => t ? Array.from({ length: b - a + 1 }, (_, i) => a + i).map(x => ({ url: u, s, v: x, cut: [x === 1 && a === 1 ? 0 : t.starts[x - 1], x < b ? t.starts[x] : (b < max ? t.ends[b - 1] : Infinity)] })) : [{ url: u, s, v: 1, whole: true }], { from: a, range: { s, from: a, to: b } })
    return
  }
  play(verseTracks(reciter, s, a, b), `s${s}:${a}`)
  range = { s, from: a, to: b }; repeat = true; repeatLeft = repeatCount; changed()
}
/** من آية في صفحة المصحف إلى آخر القرآن، سورة بسورة حتى لا تُبنى آلاف المقاطع مقدمًا */
function continueHafs(s: number, v = 1): void {
  const keepSleepSura = sleepSura, keepSleepUntil = sleepUntil
  play(verseTracks(reciter, s, v, COUNTS[s - 1]), `p${s}:${v}`)
  sleepSura = keepSleepSura; sleepUntil = keepSleepUntil
  more = s < 114 ? () => continueHafs(s + 1, 1) : null
  changed()
}
export const playOn = (s: number, v: number): void => {
  if (reciter.read) {
    const r = reciter
    playTimedHafs(s, `p${s}:${v}`, (u, t) => timedFromTracks(u, s, v, t), { from: v, next: s < 114 ? () => continueTimedHafs(r, s + 1) : undefined })
    return
  }
  play(verseTracks(reciter, s, v, COUNTS[s - 1]), `p${s}:${v}`)
  more = s < 114 ? () => continueHafs(s + 1, 1) : null
  changed()
}
/** بداية كل آية ونهايتها داخل ملف السورة. لا نقبل توقيتًا لا يطابق عدد آيات السورة في هذه الرواية */
const timingCacheKey = (read: number, s: number): string => `https://www.mp3quran.net/api/v3/ayat_timing?surah=${s}&read=${read}`
interface SuraTiming { starts: number[]; ends: number[] }
async function suraTimings(read: number, s: number, count: number): Promise<SuraTiming> {
  const q = `surah=${s}&read=${read}`, get = async (u: string): Promise<{ ayah: number; start_time: number; end_time?: number }[]> => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json() }
  const cachedTiming = await cachedJson(timingCacheKey(read, s))
  const all = cachedTiming ?? await get(timingCacheKey(read, s)).catch(() => get(`./timing?${q}`)), starts: number[] = [], ends: number[] = []
  for (const x of all) if (x.ayah > 0) {
    starts[x.ayah - 1] = x.start_time
    if (typeof x.end_time === 'number' && x.end_time > x.start_time) ends[x.ayah - 1] = x.end_time
  }
  starts[0] ??= 0
  if (starts.length !== count) throw new Error('count'); for (let i = 1; i < count; i++) if (!(starts[i] > starts[i - 1])) throw new Error('order')
  for (let i = 0; i < count; i++) ends[i] ??= i + 1 < count ? starts[i + 1] : Infinity
  return { starts, ends }
}
export interface Guest { r: string; id: string; name: string; base: string; read?: number }
/** تلاوة رواية غير حفص، من آية إلى آخر القرآن. الأرقام أرقام الرواية نفسها */
export function playGuest(g: Guest, s: number, v: number, count: (s: number) => number): void {
  const a = sound(), url = `${g.base}${p3(s)}.mp3`; stop(); const me = turn
  // iPhone لا يسمح بالصوت إلا داخل الضغطة نفسها، فنبدأ الملف صامتًا ثم ننتقل إلى الآية حين يصل توقيتها
  a.muted = true; a.src = url; void a.play().catch(() => undefined)
  guest = { id: 0, name: g.name, base: g.base, r: g.r }; key = `p${s}:${v}@${g.r}`; changed()
  const sura = async (n: number, from: number): Promise<void> => {
    const now = turn, u = `${g.base}${p3(n)}.mp3`, total = count(n), t = g.read ? (await qc.fetchQuery({ queryKey: ['starts', g.read, n], queryFn: () => suraTimings(g.read!, n, total) }).catch(() => undefined))?.starts : undefined
    if (turn !== now) return
    if (g.read && !t && from > 1) toast('لا توقيت لآيات هذه السورة مع هذا القارئ، فتسمعها من أولها.')
    list = t ? Array.from({ length: total - from + 1 }, (_, i) => from + i).map(x => ({ url: u, s: n, v: x, cut: [x === 1 ? 0 : t[x - 1], x < total ? t[x] : Infinity] })) : [{ url: u, s: n, v: 1, whole: true }]
    repeat = false; repeatLeft = 0; missed = -9; more = n < 114 ? () => void sura(n + 1, 1) : null; void load(0)
  }
  if (me === turn) void sura(s, v)
}
export const playWord = (s: number, v: number, w: number): void => play([{ url: wordUrl(s, v, w), s, v, w }], `w${s}:${v}:${w}`)
export const playWords = (s: number, v: number, n: number): void => play(wordTracks(s, v, n), `ww${s}:${v}`)
/** سماع الإعراب: كلمة، أو آية كاملة، أو من آية إلى آخر السورة مع تلاوة كل آية قبل إعرابها */
export function playIrab(sura: Sura, s: number, v: number, w = 0, rest = false): void {
  primeVoice()
  if (!rest) { play(w ? irabTracks(sura, s, v, w, w) : irabTracks(sura, s, v, 1, sura[v - 1].length), w ? `iw${s}:${v}:${w}` : `iv${s}:${v}`); return }
  if (reciter.read) {
    const total = COUNTS[s - 1]
    playTimedHafs(s, `is${s}`, (u, t) => Array.from({ length: total - v + 1 }, (_, i) => v + i).flatMap(x => [{ url: u, s, v: x, head: true, ...(t ? { cut: [x === 1 && v === 1 ? 0 : t.starts[x - 1], x < total ? t.ends[x - 1] : Infinity] } : {}) }, ...irabTracks(sura, s, x, 1, sura[x - 1].length)]))
    return
  }
  play(verseTracks(reciter, s, v, COUNTS[s - 1]).flatMap(t => (t.basmala ? [{ ...t, head: true }] : [{ ...t, head: true }, ...irabTracks(sura, s, t.v, 1, sura[t.v - 1].length)])), `is${s}`)
}
export const setRepeat = (v: boolean): void => { repeat = v; if (!v) range = null; repeatLeft = repeatCount; changed() }
export const setRepeatCount = (n: number): void => { repeatCount = n; repeatLeft = n; if (n > 0) repeat = true; changed() }
export function setSleep(mode: number | 'sura'): void {
  clearTimeout(sleepTimer); sleepTimer = 0
  if (mode === 'sura') { sleepSura = true; sleepUntil = 0 }
  else if (mode <= 0) { sleepSura = false; sleepUntil = 0 }
  else {
    sleepSura = false; sleepUntil = Date.now() + mode * 60_000
    sleepTimer = window.setTimeout(() => { stop(); toast('توقفت التلاوة بعد انتهاء المؤقت') }, mode * 60_000)
  }
  changed()
}
export function setReciter(id: number): void {
  reciter = RECITERS.find(r => r.id === id) ?? RECITERS[0]; setSetting('reciter', reciter.id)
  if (guest) { changed(); return }
  if (irabMode()) {
    const had = list
    timing = null
    if (reciter.read) {
      const m = /^is(\d+)$/.exec(key)
      for (const t of had) if (!t.w && !t.text) { t.url = guestAudioUrl(reciter.base, t.s); delete t.cut; delete t.whole }
      if (m) {
        const s = +m[1], read = reciter.read, total = COUNTS[s - 1], me = turn
        void qc.fetchQuery({ queryKey: ['starts', read, s], queryFn: () => suraTimings(read, s, total) }).then(st => {
          if (turn !== me || list !== had || reciter.read !== read) return
          for (const t of had) if (!t.w && !t.text && t.s === s) t.cut = t.basmala ? [0, st.starts[0]] : [st.starts[t.v - 1], t.v < total ? st.ends[t.v - 1] : Infinity]
        }, () => undefined)
      }
    } else {
      for (const t of had) if (!t.w && !t.text) { delete t.cut; delete t.whole; t.url = verseUrl(reciter, t.s, t.basmala ? 1 : t.v) }
      if (had[0]?.basmala) had[0].url = verseUrl(reciter, 1, 1)
    }
    changed(); return
  }
  if (list.length && !list[at].w) {
    const { s, v } = list[at], k = key
    if (range) playRange(range.s, range.from, range.to)
    else if (k.startsWith('s')) playFrom(s, v)
    else if (k.startsWith('p')) playOn(s, v)
    else playVerse(s, v)
  } else changed()
}
export const setRate = (v: number): void => { rate = v; if (el) { el.defaultPlaybackRate = v; el.playbackRate = v } changed() }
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
async function cachedJson(url: string): Promise<{ ayah: number; start_time: number; end_time?: number }[] | null> {
  if (!canSave()) return null
  try { const r = await (await caches.open(STORE)).match(url); return r ? (await r.json()) as { ayah: number; start_time: number; end_time?: number }[] : null } catch { return null }
}
async function cacheTiming(c: Cache, read: number, s: number): Promise<void> {
  const tu = timingCacheKey(read, s)
  const tr = await fetch(tu).catch(() => fetch(`./timing?surah=${s}&read=${read}`)).catch(() => null)
  if (tr?.ok) {
    const tb = await tr.blob()
    if (tb.size) await c.put(tu, new Response(tb, { headers: { 'Content-Type': 'application/json', 'Content-Length': String(tb.size) } })).catch(() => undefined)
  }
}
const suraUrls = (r: Reciter, s: number): string[] => (r.read ? [guestAudioUrl(r.base, s)] : [...new Set(verseTracks(r, s, 1, COUNTS[s - 1]).map(t => t.url))])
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
      await c.put(u, new Response(b, { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(b.size) } })); tick(++done, urls.length)
    }
  }
  // ننتظر ما بدأ تنزيله حتى لو فشل ملف، فلا يضيع ما وصل
  const bad = (await Promise.allSettled([run(), run(), run(), run()])).find(x => x.status === 'rejected')
  if (bad) throw (bad as PromiseRejectedResult).reason
  if (r.read && !stopped()) await cacheTiming(c, r.read, s)
}
async function entrySize(c: Cache, req: RequestInfo | URL): Promise<number> {
  const res = await c.match(req); if (!res) return 0
  const len = Number(res.headers.get('Content-Length') || 0)
  return len > 0 ? len : (await res.blob()).size
}
export async function savedList(): Promise<{ r: Reciter; s: number; n: number; mb: number }[]> {
  if (!canSave()) return []
  const c = await caches.open(STORE), m = new Map<string, { r: Reciter; s: number; n: number; mb: number }>()
  for (const k of await c.keys()) {
    const r = RECITERS.find(x => k.url.startsWith(x.base)); if (!r) continue
    const s = +k.url.slice(r.base.length, r.base.length + 3), id = `${r.id}:${s}`, sz = await entrySize(c, k)
    const o = m.get(id) ?? { r, s, n: 0, mb: 0 }; o.n = r.read ? COUNTS[s - 1] : o.n + 1; o.mb += sz / 1048576; m.set(id, o)
  }
  // ملف البسملة وحده (1:1) محفوظ مع سور أخرى، فلا يُعرض كسورة
  return [...m.values()].filter(o => !(o.s === 1 && !o.r.read && o.n < 7)).sort((a, b) => a.r.id - b.r.id || a.s - b.s)
}
export async function dropSaved(r: Reciter, s: number): Promise<void> {
  const c = await caches.open(STORE)
  if (r.read) {
    await c.delete(guestAudioUrl(r.base, s))
    await c.delete(timingCacheKey(r.read, s))
    return
  }
  const keys = await c.keys()
  let s1Count = 0, otherSura = false
  for (const k of keys) {
    if (!k.url.startsWith(r.base)) continue
    const num = +k.url.slice(r.base.length, r.base.length + 3)
    if (num === 1) s1Count++
    else if (num !== s) otherSura = true
  }
  const others = otherSura || (s !== 1 && s1Count > 1)
  for (const u of suraUrls(r, s)) if (!(u === verseUrl(r, 1, 1) && others)) await c.delete(u)
}
export const guestAudioUrl = (base: string, s: number): string => `${base}${p3(s)}.mp3`
export async function isGuestSaved(g: Guest, s: number): Promise<boolean> {
  if (!canSave()) return false
  try { return !!(await (await caches.open(STORE)).match(guestAudioUrl(g.base, s))) } catch { return false }
}
export async function saveGuestSura(g: Guest, s: number): Promise<void> {
  const c = await caches.open(STORE), u = guestAudioUrl(g.base, s)
  const x = await fetch(u); if (!x.ok) throw new Error(String(x.status))
  const b = await x.blob(); if (!b.size) throw new Error('empty')
  await c.put(u, new Response(b, { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(b.size) } }))
  if (g.read) await cacheTiming(c, g.read, s)
}
export async function savedGuestList(): Promise<{ url: string; base: string; s: number; mb: number }[]> {
  if (!canSave()) return []
  const c = await caches.open(STORE), out: { url: string; base: string; s: number; mb: number }[] = []
  for (const k of await c.keys()) {
    const m = /^(https:\/\/cdn\.mp3quran\.net\/audio\/.+\/)(\d{3})\.mp3$/.exec(k.url)
    if (!m || RECITERS.some(r => r.base === m[1])) continue
    out.push({ url: k.url, base: m[1], s: +m[2], mb: (await entrySize(c, k)) / 1048576 })
  }
  return out.sort((a, b) => a.base.localeCompare(b.base) || a.s - b.s)
}
export async function dropGuestSaved(base: string, s: number, read?: number): Promise<void> {
  const c = await caches.open(STORE)
  await c.delete(guestAudioUrl(base, s))
  if (read) await c.delete(timingCacheKey(read, s))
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
