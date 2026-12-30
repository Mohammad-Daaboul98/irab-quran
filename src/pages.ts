import { gunzipSync, strFromU8 } from 'fflate'
import { useQuery } from '@tanstack/react-query'
import { COUNTS } from './data.ts'
/** بيانات صفحات المصحف وخطوطها. ٦٠٤ صفحات، كل سطر فيها كما في المطبوع */
export type Run = [number, number, string]
export type Line = ['h', number, string] | ['b', string] | ['t', Run[]]
/** f رقم خط QCF4 لهذه الصفحة. صفحات النص بلا f وخطها واحد */
export interface Leaf { f?: number; l: Line[] }
/** to: لكل آية هنا رقم مقابلها في حفص، وfrom بالعكس. موجودان في غير حفص فقط */
export interface Pack { pages: Leaf[]; first: Map<string, number>; to?: number[][]; from?: number[][] }
declare global { interface Window { __PAGES__?: { glyph: string; text: string; font: string } } }
export const LAST = 604
/** تحفظ خطوط المصحف هنا، لا في مخزن النسخة، فلا تضيع عند تحديث التطبيق */
const STORE = 'mushaf-v1'
const QCF = 'https://cdn.jsdelivr.net/gh/MohamadHajjRabee/quran-qcf4@5130511027e769f0a8f4eeb7f00f46bde3788d60/fonts-woff2/'
export const JUZ = Array.from({ length: 30 }, (_, i) => (i ? i * 20 + 2 - (i === 6 || i === 10 ? 1 : 0) : 1))
export const juzOf = (p: number): number => JUZ.filter(x => x <= p).length

export function index(pages: Leaf[]): Pack {
  const first = new Map<string, number>()
  pages.forEach((p, i) => p.l.forEach(l => { if (l[0] === 't') for (const [s, v] of l[1]) { const k = `${s}:${v}`; if (!first.has(k)) first.set(k, i + 1) } }))
  return { pages, first }
}
const open = (b64: string): Pack => index(JSON.parse(strFromU8(gunzipSync(Uint8Array.from(atob(b64), c => c.charCodeAt(0))))) as Leaf[])
export const countIn = (pack: Pack, s: number): number => pack.to?.[s - 1].length ?? COUNTS[s - 1]
async function load(url: string, inline?: string): Promise<Pack> {
  if (inline) return open(inline)
  const r = await fetch(url); if (!r.ok) throw new Error(`تعذّر تحميل صفحات المصحف (${r.status})`)
  return open((await r.json()) as string)
}
export const glyphQuery = { queryKey: ['pages', 'glyph'], queryFn: () => load('./pages.json', window.__PAGES__?.glyph), gcTime: Infinity }
export const textQuery = { queryKey: ['pages', 'hafs'], queryFn: () => load('./r/hafs.json', window.__PAGES__?.text), gcTime: Infinity }
export const useGlyphs = () => useQuery(glyphQuery)
/** أول آية تبدأ في الصفحة، أو الآية التي تملؤها إن لم تبدأ فيها آية */
export function firstOn(pack: Pack, p: number): [number, number] {
  const runs = pack.pages[p - 1].l.flatMap(l => (l[0] === 't' ? l[1] : [])), r = runs.find(([s, v]) => pack.first.get(`${s}:${v}`) === p) ?? runs[0]
  return [r[0], r[1]]
}
export const holds = (pack: Pack, p: number, s: number, v: number): boolean => pack.pages[p - 1].l.some(l => l[0] === 't' && l[1].some(r => r[0] === s && r[1] === v))
export const pageOf = (pack: Pack, s: number, v: number): number => pack.first.get(`${s}:${Math.min(v, countIn(pack, s))}`) ?? 1
export const surasOn = (pack: Pack, p: number): number[] => [...new Set(pack.pages[p - 1].l.flatMap(l => (l[0] === 't' ? l[1].map(r => r[0]) : [])))]
/** النص الكامل لآية داخل صفحات هذه الرواية، حتى لو انقسمت على صفحتين */
export function ayahTextIn(pack: Pack, s: number, v: number): string {
  const start = pageOf(pack, s, v), parts: string[] = []
  for (let p = start; p <= Math.min(LAST, start + 2); p++) {
    let found = false
    for (const l of pack.pages[p - 1].l) if (l[0] === 't') for (const [rs, rv, t] of l[1]) if (rs === s && rv === v) { parts.push(t); found = true }
    if (!found && parts.length) break
  }
  return parts.join(' ').trim()
}
export type FlowBlock = { kind: 'h'; s: number; text: string } | { kind: 'b'; text: string } | { kind: 'p'; runs: Run[] }
/** يدمج الأسطر المتتالية في فقرات مرنة تلتف بعرض الشاشة عند تكبير الخط مع إبقاء كل آية قابلة للضغط */
export function mergeFlow(lines: Line[]): FlowBlock[] {
  const out: FlowBlock[] = []
  for (const l of lines) {
    if (l[0] === 'h') out.push({ kind: 'h', s: l[1], text: l[2].trim() })
    else if (l[0] === 'b') out.push({ kind: 'b', text: l[1].trim() })
    else {
      let cur = out.at(-1)
      if (cur?.kind !== 'p') { cur = { kind: 'p', runs: [] }; out.push(cur) }
      for (const [s, v, t] of l[1]) {
        const prev = cur.runs.at(-1)
        if (prev && prev[0] === s && prev[1] === v) prev[2] = `${prev[2]} ${t}`
        else cur.runs.push([s, v, t])
      }
    }
  }
  return out
}

/* ---------- الخطوط ---------- */
export const TEXT_FONT = 'KFGQPC Hafs'
export const glyphFont = (f: number): string => `QCF4 ${f}`
const HEADS = 0
const fileOf = (f: number): string => QCF + (f === HEADS ? 'QCF4_QBSML.woff2' : `QCF4_Hafs_${String(f).padStart(2, '0')}_W.woff2`)
export const ALL_FONTS = Array.from({ length: 48 }, (_, i) => i)
const store = async (): Promise<Cache | null> => { try { return 'caches' in window && !window.__IRAB__ ? await caches.open(STORE) : null } catch { return null } }
const contentTypeFor = (url: string, fallback = 'application/octet-stream'): string => (url.includes('.woff2') ? 'font/woff2' : url.includes('.ttf') ? 'font/ttf' : url.includes('.json') ? 'application/json' : fallback)
export async function bytes(url: string): Promise<ArrayBuffer> {
  const c = await store(), hit = await c?.match(url); if (hit) return hit.arrayBuffer()
  const r = await fetch(url); if (!r.ok) throw new Error(String(r.status))
  const b = await r.arrayBuffer(); if (!b.byteLength) throw new Error('empty')
  const ct = r.headers.get('Content-Type') || contentTypeFor(url)
  await c?.put(url, new Response(b.slice(0), { headers: { 'Content-Type': ct, 'Content-Length': String(b.byteLength) } })).catch(() => undefined)
  return b
}
const live = new Map<string, Promise<void>>(), faces = new Map<string, FontFace>()
export const ready = new Set<string>()
export function add(name: string, data: () => Promise<ArrayBuffer>): Promise<void> {
  const was = live.get(name); if (was) return was
  if (typeof FontFace === 'undefined') return Promise.reject(new Error('no fonts'))
  const p = data().then(async b => { const f = await new FontFace(name, b).load(); document.fonts.add(f); faces.set(name, f); ready.add(name) }).catch(e => { live.delete(name); throw e })
  live.set(name, p); return p
}
/** أبقينا ستة خطوط فقط في الذاكرة، ومعها خط العناوين والبسملة. الباقي يعود من مخزن الجهاز */
export function loadGlyph(f: number): Promise<void> {
  const p = add(glyphFont(f), () => bytes(fileOf(f)))
  const old = [...faces.keys()].filter(k => k.startsWith('QCF4') && k !== glyphFont(0) && k !== glyphFont(1) && k !== glyphFont(f))
  for (const k of old.slice(0, Math.max(0, old.length - 5))) { document.fonts.delete(faces.get(k)!); faces.delete(k); live.delete(k); ready.delete(k) }
  return p
}
export const loadText = (): Promise<void> => add(TEXT_FONT, async () => (window.__PAGES__ ? Uint8Array.from(atob(window.__PAGES__.font), c => c.charCodeAt(0)).buffer : bytes('./r/hafs.ttf')))
export const fontsFor = (leaf: Leaf): number[] => [...new Set([leaf.f!, ...leaf.l.flatMap(l => (l[0] === 'h' ? [HEADS] : l[0] === 'b' ? [1] : []))])]
export const canKeep = (): boolean => 'caches' in window && !window.__IRAB__
export async function keptFonts(): Promise<number> { const c = await store(); if (!c) return 0; const have = new Set((await c.keys()).map(k => k.url)); return ALL_FONTS.filter(f => have.has(fileOf(f))).length }
export async function keepAll(tick: (n: number) => void, stopped: () => boolean): Promise<void> {
  const c = await store(); if (!c) return
  const have = new Set((await c.keys()).map(k => k.url)), todo = ALL_FONTS.filter(f => !have.has(fileOf(f))); let n = ALL_FONTS.length - todo.length; tick(n)
  const run = async (): Promise<void> => { for (let f = todo.shift(); f !== undefined && !stopped(); f = todo.shift()) { await bytes(fileOf(f)); tick(++n) } }
  const bad = (await Promise.allSettled([run(), run(), run()])).find(x => x.status === 'rejected'); if (bad) throw (bad as PromiseRejectedResult).reason
}
async function cachedSize(c: Cache, req: RequestInfo | URL): Promise<number> {
  const res = await c.match(req); if (!res) return 0
  const len = Number(res.headers.get('Content-Length') || 0)
  return len > 0 ? len : (await res.arrayBuffer()).byteLength
}
export async function mushafCacheStats(): Promise<{ fonts: number; fontMb: number; riwayat: { id: string; mb: number }[] }> {
  const c = await store(); if (!c) return { fonts: 0, fontMb: 0, riwayat: [] }
  const qcfSet = new Set(ALL_FONTS.map(fileOf)), riw = new Map<string, number>()
  let fonts = 0, fontBytes = 0
  for (const k of await c.keys()) {
    if (qcfSet.has(k.url)) { fonts++; fontBytes += await cachedSize(c, k); continue }
    const m = /\/r\/([a-z]+)\.(?:json|ttf)(?:\?|$)/.exec(k.url)
    if (m && m[1] !== 'hafs') riw.set(m[1], (riw.get(m[1]) ?? 0) + (await cachedSize(c, k)))
  }
  return { fonts, fontMb: fontBytes / 1048576, riwayat: [...riw.entries()].map(([id, b]) => ({ id, mb: b / 1048576 })) }
}
export async function dropFonts(): Promise<void> {
  const c = await store(); if (!c) return
  for (const f of ALL_FONTS) await c.delete(fileOf(f))
}
export async function dropRiwaya(id: string): Promise<void> {
  const c = await store(); if (!c) return
  for (const k of await c.keys()) if (new RegExp(`/r/${id}\\.(?:json|ttf)(?:\\?|$)`).test(k.url)) await c.delete(k)
}
