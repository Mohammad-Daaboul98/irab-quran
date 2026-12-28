import Dexie from 'dexie'
export interface Mark { id: string; at: number; name?: string }
export interface Note { id: string; ref: string; text: string; at: number }
export interface Example { id: string; text: string; parts: { w: string; i: string }[]; at: number }
export interface Progress { id: string; best: number; total: number; at: number }
export interface Review { id: string; box: number; due: number }
export interface Kv { id: string; value: unknown }
interface Tables { marks: Mark; notes: Note; examples: Example; progress: Progress; review: Review; kv: Kv }
export type TableName = keyof Tables
export const TABLES: TableName[] = ['marks', 'notes', 'examples', 'progress', 'review', 'kv']

let dx: Dexie | null = null
const mem = Object.fromEntries(TABLES.map(t => [t, new Map<string, unknown>()])) as Record<TableName, Map<string, unknown>>
/** صحيح إن كان الجهاز يحفظ فعلًا، وإلا فالبيانات تبقى حتى إغلاق الصفحة فقط */
export let durable = false

export async function openDb(): Promise<void> {
  try {
    const d = new Dexie('irab')
    d.version(1).stores(Object.fromEntries(TABLES.map(t => [t, 'id'])))
    await d.open(); dx = d; durable = true
    void navigator.storage?.persist?.().catch(() => false)
  } catch { dx = null; durable = false }
}
export async function all<T extends TableName>(t: T): Promise<Tables[T][]> {
  return (dx ? await dx.table(t).toArray() : [...mem[t].values()]) as Tables[T][]
}
export async function get<T extends TableName>(t: T, id: string): Promise<Tables[T] | undefined> {
  return (dx ? await dx.table(t).get(id) : mem[t].get(id)) as Tables[T] | undefined
}
export async function put<T extends TableName>(t: T, v: Tables[T]): Promise<void> { if (dx) await dx.table(t).put(v); else mem[t].set(v.id, v) }
export async function del(t: TableName, id: string): Promise<void> { if (dx) await dx.table(t).delete(id); else mem[t].delete(id) }
export async function setting<T>(id: string, fallback: T): Promise<T> { const v = await get('kv', id); return v ? (v.value as T) : fallback }
export const save = (id: string, value: unknown): Promise<void> => put('kv', { id, value })
export const uid = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

export interface Backup { app: 'irab'; version: 1; at: string; data: Partial<Record<TableName, { id: string }[]>> }
export async function exportAll(): Promise<Backup> {
  const data: Backup['data'] = {}
  for (const t of TABLES) data[t] = await all(t)
  return { app: 'irab', version: 1, at: new Date().toISOString(), data }
}
const isStr = (x: unknown): x is string => typeof x === 'string'
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const VALID: Record<TableName, (r: Record<string, unknown>) => boolean> = {
  marks: r => isNum(r.at) && (r.name === undefined || isStr(r.name)), notes: r => isStr(r.text) && isStr(r.ref) && isNum(r.at),
  examples: r => isStr(r.text) && isNum(r.at) && Array.isArray(r.parts) && r.parts.every(p => p && isStr(p.w) && isStr(p.i)),
  progress: r => isNum(r.best) && isNum(r.total) && isNum(r.at), review: r => isNum(r.box) && isNum(r.due), kv: r => 'value' in r,
}
/** يضيف النسخة فوق الموجود. السطر الذي له نفس المعرّف يأخذ قيمة النسخة. يفحص كل شيء قبل أن يكتب */
export async function importAll(text: string): Promise<number> {
  let b: Backup
  try { b = JSON.parse(text) as Backup } catch { throw new Error('هذا النص ليس نسخة احتياطية صالحة') }
  if (b?.app !== 'irab' || b.version !== 1 || !b.data) throw new Error('هذه النسخة ليست من هذا التطبيق')
  const rows: [TableName, { id: string }][] = []
  for (const t of TABLES) for (const r of b.data[t] ?? []) {
    if (!r || !isStr(r.id) || !VALID[t](r as unknown as Record<string, unknown>)) throw new Error('في النسخة سطر تالف، ولم يُستورد شيء')
    rows.push([t, r])
  }
  const write = async (): Promise<void> => { for (const [t, r] of rows) await put(t, r as never) }
  if (dx) await dx.transaction('rw', TABLES.map(t => dx!.table(t)), write); else await write()
  return rows.length
}
const DAY = 86_400_000
const GAPS = [0, 1, 3, 7, 16, 35]
/** نظام الصناديق: الخطأ يدخل المراجعة، وكل إجابة صحيحة تبعد موعدها، وبعد آخر صندوق تخرج */
export async function grade(key: string, ok: boolean, now = Date.now()): Promise<void> {
  const r = await get('review', key)
  if (!ok) { await put('review', { id: key, box: 0, due: now }); return }
  if (!r) return
  const box = r.box + 1
  if (box >= GAPS.length) await del('review', key); else await put('review', { id: key, box, due: now + GAPS[box] * DAY })
}
export async function due(now = Date.now()): Promise<Review[]> { return (await all('review')).filter(r => r.due <= now).sort((a, b) => a.due - b.due) }
export async function dropReviewPrefix(prefix: string): Promise<number> {
  const hits = (await all('review')).filter(r => r.id.startsWith(prefix))
  for (const r of hits) await del('review', r.id)
  return hits.length
}
export async function reviewStats(now = Date.now()): Promise<{ total: number; due: number; boxes: number[] }> {
  const rows = await all('review'), boxes = GAPS.map(() => 0); let waiting = 0
  for (const r of rows) {
    if (r.due <= now) waiting++
    const b = Math.min(Math.max(0, Math.floor(r.box)), boxes.length - 1)
    boxes[b]++
  }
  return { total: rows.length, due: waiting, boxes }
}
