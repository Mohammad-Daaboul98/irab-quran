import type { ReactNode } from 'react'
/** أدوات بلا مكونات: مخزن حالة صغير، والتنقل، واللوح السفلي، والتنبيهات */
export const cn = (...x: (string | false | null | undefined)[]): string => x.filter(Boolean).join(' ')
export const shuffle = <T>(a: readonly T[]): T[] => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
/** العدد مع تمييزه: مفرد، مثنى، جمع بعد ٣ إلى ١٠، ومفرد منصوب بعد ١١ */
export function count(n: number, one: string, two: string, few: string, many: string): string {
  const d = n % 100; if (n === 1) return one; if (n === 2) return two
  return `${n.toString().replace(/\d/g, x => '٠١٢٣٤٥٦٧٨٩'[+x])} ${d >= 3 && d <= 10 ? few : many}`
}
export const verses = (n: number): string => count(n, 'آية واحدة', 'آيتان', 'آيات', 'آية')
export interface Store<T> { get: () => T; set: (v: T) => void; sub: (f: () => void) => () => void }
export function createStore<T>(v: T): Store<T> {
  const fs = new Set<() => void>()
  return { get: () => v, set: x => { if (x !== v) { v = x; fs.forEach(f => f()) } }, sub: f => { fs.add(f); return () => { fs.delete(f) } } }
}
export interface Toast { text: string; act?: { label: string; run: () => void } }
export const toasts = createStore<Toast | null>(null)
let timer = 0
export function toast(text: string, act?: Toast['act']): void { toasts.set({ text, act }); clearTimeout(timer); if (!act) timer = window.setTimeout(() => toasts.set(null), 3000) }

/* ---------- الشاشات ---------- */
export type Move = 'push' | 'pop' | 'tab'
export const TABS = ['home', 'mushaf', 'lessons', 'quiz', 'book']
const read = (): string => decodeURIComponent(location.hash.slice(1)) || 'home'
const isTab = (h: string): boolean => TABS.includes(h.split('-')[0])
export const route = createStore<{ hash: string; move: Move; y: number }>({ hash: read(), move: 'tab', y: 0 })
const trail = [read()], ys = new Map<string, number>()
function arrive(): void {
  const hash = read(), now = route.get().hash
  if (hash === now) return
  ys.set(now, scrollY)
  const pop = trail.at(-2) === hash, tab = isTab(hash) && isTab(now)
  if (pop) trail.pop(); else trail.push(hash)
  route.set({ hash, move: tab ? 'tab' : pop || isTab(hash) ? 'pop' : 'push', y: pop ? ys.get(hash) ?? 0 : 0 })
}
export function go(hash: string): void {
  if (sheet.get()?.open) { hide(); if (pushed) { pushed = false; history.replaceState(null, '', '#' + hash); arrive(); return } }
  location.hash = hash
}
export const back = (fallback: string): void => { if (trail.length > 1) history.back(); else go(fallback) }

/* ---------- اللوح السفلي: واحد فقط، وزر الرجوع في الهاتف يغلقه ---------- */
export interface Sheet { open: boolean; label: string; body: ReactNode; key: number }
export const sheet = createStore<Sheet | null>(null)
let pushed = false, key = 0
const hide = (): void => { const s = sheet.get(); if (s?.open) sheet.set({ ...s, open: false }) }
export function showSheet(label: string, body: ReactNode): void {
  const was = sheet.get()?.open
  sheet.set({ open: true, label, body, key: ++key })
  if (!was) { try { history.pushState({ sheet: 1 }, ''); pushed = true } catch { pushed = false } }
}
export function closeSheet(): void { const p = pushed; pushed = false; hide(); if (p) history.back() }
try { history.scrollRestoration = 'manual' } catch { /* غير مدعوم */ }
addEventListener('popstate', () => { if (sheet.get()?.open && pushed) { pushed = false; hide() } arrive() })
addEventListener('hashchange', arrive)
