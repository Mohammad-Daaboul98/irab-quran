import { Drawer } from '@base-ui/react/drawer'
import { Switch as Toggle } from '@base-ui/react/switch'
import { Check, ChevronLeft, ChevronRight, ChevronsUpDown, CircleStop, Minus, Plus, RotateCcw, Search, Volume2, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react'
import { player, RECITERS, setReciter, stop } from './audio.ts'
import { ar, plain } from './data.ts'
import logoUrl from './logo.svg?inline'
import { back, closeSheet, cn, route, sheet, showSheet, toasts, type Store } from './ui.ts'

export const useStore = <T,>(s: Store<T>): T => useSyncExternalStore(s.sub, s.get)

/* ---------- أزرار ---------- */
const LOOK = {
  main: 'bg-primary text-primary-foreground font-semibold shadow-sm',
  soft: 'bg-secondary text-foreground font-semibold',
  glass: 'glass text-foreground',
  plain: 'text-muted-foreground',
  danger: 'bg-secondary text-destructive font-semibold',
}
const SIZE = { md: 'min-h-13 px-5 rounded-2xl gap-2', sm: 'min-h-11 px-4 rounded-full gap-1.5 text-[.95rem]', icon: 'size-12 rounded-full', wide: 'min-h-14 w-full px-5 rounded-2xl gap-2 text-[1.05rem]' }
type ButtonProps = ComponentProps<'button'> & { look?: keyof typeof LOOK; size?: keyof typeof SIZE; icon?: LucideIcon }
const face = (look: keyof typeof LOOK, size: keyof typeof SIZE, extra?: string): string => cn('press inline-flex shrink-0 items-center justify-center text-center disabled:opacity-40', LOOK[look], SIZE[size], extra)
export function Button({ look = 'soft', size = 'md', icon: Icon, className, children, ...p }: ButtonProps) {
  return <button type="button" className={face(look, size, className)} {...p}>{Icon && <Icon className="size-[1.25em] shrink-0" aria-hidden />}{children}</button>
}
export function LinkButton({ look = 'soft', size = 'md', icon: Icon, className, children, ...p }: ComponentProps<'a'> & Pick<ButtonProps, 'look' | 'size' | 'icon'>) {
  return <a className={face(look, size, className)} {...p}>{Icon && <Icon className="size-[1.25em] shrink-0" aria-hidden />}{children}</a>
}
/** يشغّل صوتًا، ويصير «أوقف الصوت» وهو يعمل */
export function Listen({ label, id, act, iconOnly, icon, ...p }: { label: string; id: string; act: () => void; iconOnly?: boolean } & Omit<ButtonProps, 'id'>) {
  const on = useStore(player).key === id, text = on ? 'أوقف الصوت' : label
  return <Button {...p} icon={on ? CircleStop : icon ?? Volume2} aria-label={iconOnly ? text : undefined} aria-pressed={on} onClick={() => { if (on) stop(); else act() }}>{iconOnly ? null : text}</Button>
}
/** حذف بضغطتين */
export function Confirm({ label, sure, act }: { label: string; sure: string; act: () => void }) {
  const [armed, arm] = useState(false)
  useEffect(() => { if (!armed) return; const t = setTimeout(() => arm(false), 3500); return () => clearTimeout(t) }, [armed])
  return <Button look={armed ? 'danger' : 'plain'} size="sm" onClick={() => { if (armed) act(); else arm(true) }}>{armed ? sure : label}</Button>
}

/** الشعار نفسه الذي على شاشة الهاتف */
export const Logo = ({ className }: { className?: string }) => <img src={logoUrl} alt="" className={cn('shrink-0 rounded-[23%]', className)} />

/* ---------- صفحة: عنوان كبير يصغر داخل شريط زجاجي عند التمرير ---------- */
export function Page({ title, sub, up, actions, ready = true, hero, logo, className, children }: { title: string; sub?: string; logo?: boolean; up?: string; actions?: ReactNode; ready?: boolean; hero?: boolean; className?: string; children: ReactNode }) {
  const [stuck, stick] = useState(false), y = useRef(route.get().y)
  useLayoutEffect(() => { if (ready) scrollTo(0, y.current) }, [ready])
  useEffect(() => { const f = (): void => stick(scrollY > (hero ? 150 : 56)); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f) }, [hero])
  return <div className={cn('page mx-auto w-full max-w-3xl px-4 pb-6', className)}>
    <header className="sticky top-0 z-20 -mx-4 px-4 pt-[calc(env(safe-area-inset-top)+.6rem)] pb-2 pointer-events-none">
      <div className="flex h-12 items-center gap-2 *:pointer-events-auto">
        {up !== undefined && <Button look="glass" size="icon" icon={ChevronRight} aria-label="رجوع" onClick={() => back(up)} />}
        <div aria-hidden={!stuck} className={cn('glass min-w-0 truncate rounded-full px-5 py-2 font-semibold transition duration-200', !stuck && 'pointer-events-none! -translate-y-2 opacity-0')}>{title}</div>
        <div className="ms-auto flex items-center gap-2">{actions}</div>
      </div>
    </header>
    {!hero && <div className="mt-1 mb-5"><h1 className="flex items-center gap-3.5 text-[2rem] leading-tight font-semibold tracking-[-0.01em]">{logo && <Logo className="size-14 shadow-sm" />}{title}</h1>{sub && <p className="mt-1 text-[.98rem] text-muted-foreground">{sub}</p>}</div>}
    {ready ? children : <Skeleton />}
  </div>
}
export const Skeleton = () => <div className="grid min-h-[70vh] content-start gap-4" role="status" aria-label="يفتح الصفحة">{[9, 5, 5].map((x, i) => <div key={i} className="animate-pulse rounded-3xl bg-secondary" style={{ height: `${x}rem` }} />)}</div>
export const Heading = ({ children, className }: { children: ReactNode; className?: string }) => <h2 className={cn('mt-8 mb-3 flex items-center justify-between gap-2 text-[1.3rem] leading-snug font-semibold', className)}>{children}</h2>

/* ---------- قائمة صفوف كما في إعدادات الهاتف ---------- */
export const Group = ({ children, className, ...p }: ComponentProps<'div'>) => <div {...p} className={cn('group-list overflow-hidden rounded-3xl bg-card', className)}>{children}</div>
interface RowProps { icon?: LucideIcon; lead?: ReactNode; title: ReactNode; sub?: ReactNode; value?: ReactNode; end?: ReactNode; href?: string; onClick?: () => void; label?: string; className?: string }
export function Row({ icon: Icon, lead, title, sub, value, end, href, onClick, label, className }: RowProps) {
  const valId = useId(), described = label && value ? valId : undefined
  const body = <>
    {lead ?? (Icon && <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary/85 text-primary ring-1 ring-border/60"><Icon className="size-5" aria-hidden /></span>)}
    <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span>{sub && <span className="block text-[.95rem] leading-snug text-muted-foreground">{sub}</span>}</span>
    {value && <span id={described} className="max-w-[55%] truncate text-muted-foreground">{value}</span>}
    {end ?? ((href ?? onClick) && <ChevronLeft className="size-5 shrink-0 text-muted-foreground" aria-hidden />)}
  </>
  const c = cn('flex min-h-16 w-full items-center gap-3.5 px-4 py-2.5 text-start', className)
  if (href) return <a href={href} aria-label={label} aria-describedby={described} className={cn(c, 'row')}>{body}</a>
  if (onClick) return <button type="button" aria-label={label} aria-describedby={described} onClick={onClick} className={cn(c, 'row')}>{body}</button>
  return <div className={c}>{body}</div>
}
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <Toggle.Root checked={checked} onCheckedChange={onChange} aria-label={label} className="switch"><Toggle.Thumb className="switch-thumb" /></Toggle.Root>
}
export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  const i = options.findIndex(o => o[0] === value)
  return <div role="radiogroup" aria-label={label} className="relative flex rounded-2xl bg-secondary p-1">
    <span aria-hidden className="absolute inset-y-1 start-1 rounded-xl bg-card shadow-sm transition-transform duration-300 ease-out" style={{ width: `calc((100% - .5rem) / ${options.length})`, transform: `translateX(${i * -100}%)` }} />
    {options.map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)} className={cn('relative min-h-11 flex-1 px-2', v === value && 'font-semibold')}>{t}</button>)}
  </div>
}

/* ---------- اختيار من قائمة: لوح يصعد من الأسفل بدل قائمة المتصفح ---------- */
export interface Option { value: string; label: string; sub?: string }
export function Options({ value, options, onChange, find, label }: { value: string; options: Option[]; onChange: (v: string) => void; find?: string; label?: string }) {
  const [q, type] = useState(''), k = plain(q), here = useRef<HTMLButtonElement>(null)
  useEffect(() => { here.current?.scrollIntoView({ block: 'center' }) }, [])
  return <>
    {find && <SearchBox value={q} onChange={type} label={find} className="mb-3" />}
    <Group role="listbox" aria-label={label}>{options.filter(o => !k || plain(o.label).includes(k)).map(o => <button key={o.value} ref={o.value === value ? here : undefined} type="button" role="option" aria-selected={o.value === value} className="row flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start" onClick={() => { closeSheet(); onChange(o.value) }}>
      <span className={cn('flex-1', o.value === value && 'font-semibold')}>{o.label}{o.sub && <span className="block text-[.95rem] text-muted-foreground">{o.sub}</span>}</span>{o.value === value && <Check className="size-5.5 text-gold" aria-hidden />}</button>)}</Group>
  </>
}
export const pick = (label: string, value: string, options: Option[], onChange: (v: string) => void, find?: string): void => showSheet(label, <Options {...{ value, options, onChange, find, label }} />)
export const pickReciter = (): void => showSheet('القارئ', <>
  <p className="mb-3 px-1 text-[.95rem] text-muted-foreground">القارئ الذي تختاره يتلو الآيات والسور. أما الكلمة وحدها وسماع إعرابها فمن تسجيل كلمات واحد مع كل القراء.</p>
  <Options label="القارئ" value={String(player.get().reciter.id)} options={RECITERS.map(r => { const [label, sub] = r.name.split('، '); return { value: String(r.id), label, sub: r.plain ? 'بلا تلوين الكلمة أثناء التلاوة' : sub } })} onChange={v => setReciter(+v)} />
</>)
export function PickRow({ label, value, options, onChange, find, icon }: { label: string; value: string; options: Option[]; onChange: (v: string) => void; find?: string; icon?: LucideIcon }) {
  return <Row icon={icon} title={label} value={options.find(o => o.value === value)?.label} label={label} end={<ChevronsUpDown className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />} onClick={() => pick(label, value, options, onChange, find)} />
}
export function SearchBox({ value, onChange, label, className }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  return <label className={cn('card flex min-h-14 items-center gap-3 rounded-2xl bg-card px-4 focus-within:ring-2 focus-within:ring-ring', className)}><Search className="size-5.5 shrink-0 text-muted-foreground" aria-hidden />
    <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={label} aria-label={label} enterKeyHint="search" className="min-w-0 flex-1 bg-transparent py-3 outline-none placeholder:text-muted-foreground" />
    {value && <button type="button" aria-label="امسح البحث" className="-me-2 grid size-11 place-items-center" onClick={() => onChange('')}><X className="size-5" aria-hidden /></button>}</label>
}
const field = 'w-full rounded-2xl bg-card px-4 py-3 outline-none ring-1 ring-border focus:ring-2 focus:ring-ring placeholder:text-muted-foreground'
export const Input = (p: ComponentProps<'input'>) => <input {...p} className={cn(field, 'min-h-14', p.className)} />
export const Area = (p: ComponentProps<'textarea'>) => <textarea {...p} className={cn(field, 'leading-relaxed', p.className)} />
function Ask({ title, start, save, hint }: { title: string; start: string; save: (v: string) => void; hint: string }) {
  const [v, set] = useState(start), box = useRef<HTMLTextAreaElement>(null)
  return <div className="grid gap-4"><Area ref={box} rows={6} value={v} onChange={e => set(e.target.value)} placeholder={hint} aria-label={title} /><Button look="main" size="wide" onClick={() => { if (!v.trim()) { box.current?.focus(); return } closeSheet(); save(v.trim()) }}>حفظ</Button></div>
}
export const ask = (title: string, start: string, save: (v: string) => void, hint = ''): void => showSheet(title, <Ask {...{ title, start, save, hint }} />)

/* ---------- المضيف الواحد للوح والتنبيه ---------- */
export function SheetHost() {
  const s = useStore(sheet), body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (body.current) body.current.scrollTop = 0 }, [s?.key])
  return <Drawer.Root open={!!s?.open} onOpenChange={o => { if (!o) closeSheet() }} onOpenChangeComplete={o => { if (!o && !sheet.get()?.open) sheet.set(null) }}>
    <Drawer.VirtualKeyboardProvider><Drawer.Portal><Drawer.Backdrop className="backdrop" /><Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <Drawer.Popup className="sheet" initialFocus={false}>
        <div className="grab shrink-0 border-b border-border/60 px-5 pt-2.5 pb-2.5"><span className="mx-auto block h-1.5 w-11 rounded-full bg-muted-foreground/40" />
          <div className="mt-2 flex items-center gap-3"><Drawer.Title className="min-w-0 flex-1 truncate text-[1.22rem] font-semibold">{s?.label}</Drawer.Title><Drawer.Close className="press grid size-11 shrink-0 place-items-center rounded-full bg-secondary" aria-label="إغلاق"><X className="size-5.5" aria-hidden /></Drawer.Close></div></div>
        <Drawer.Content ref={body} className="sheet-body"><div key={s?.key} className="swap">{s?.body}</div></Drawer.Content>
      </Drawer.Popup></Drawer.Viewport></Drawer.Portal></Drawer.VirtualKeyboardProvider>
  </Drawer.Root>
}
export function ToastHost() {
  const t = useStore(toasts)
  return <div id="toast" role="status" className={cn('toast', t && 'on')}>{t && <div className="glass-thick flex items-center gap-3 rounded-3xl px-5 py-3 font-semibold"><span>{t.text}</span>{t.act && <Button look="main" size="sm" onClick={t.act.run}>{t.act.label}</Button>}{t.act && <button type="button" aria-label="لاحقًا" className="-me-2 grid size-10 place-items-center" onClick={() => toasts.set(null)}><X className="size-5" aria-hidden /></button>}</div>}</div>
}
/** شريط عائم حي لتغيير حجم خط القرآن ومشاهدة الصفحة تتغير فورًا */
export function SizeBar({ size, setSize, fixed, onClose }: { size: number; setSize: (n: number) => void; fixed?: boolean; onClose: () => void }) {
  const clamp = (n: number): number => Math.round(Math.min(2, Math.max(0.8, n)) * 10) / 10
  return <div className={cn('size-bar glass-thick', fixed && 'fixed-bar')} role="region" aria-label="حجم خط القرآن">
    <Button look="soft" size="icon" className="size-9!" icon={Minus} aria-label="تصغير خط القرآن" disabled={size <= 0.8} onClick={() => setSize(clamp(size - 0.1))} />
    <input type="range" min=".8" max="2" step=".1" value={size} aria-label="حجم خط القرآن" onChange={e => setSize(clamp(+e.target.value))} className="size-range min-w-0 flex-1" />
    <Button look="soft" size="icon" className="size-9!" icon={Plus} aria-label="تكبير خط القرآن" disabled={size >= 2} onClick={() => setSize(clamp(size + 0.1))} />
    <span className="min-w-11 text-center text-[.86rem] font-semibold">{ar(Math.round(size * 100))}٪</span>
    {size !== 1 && <Button look="plain" size="icon" className="size-8!" icon={RotateCcw} aria-label="إعادة الحجم الافتراضي" onClick={() => setSize(1)} />}
    <Button look="plain" size="icon" className="size-8!" icon={X} aria-label="إغلاق شريط حجم الخط" onClick={onClose} />
  </div>
}
