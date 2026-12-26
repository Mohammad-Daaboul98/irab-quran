import { ArrowDown, ChevronLeft, Copy, Download, Ellipsis, EllipsisVertical, Share, SquarePlus } from 'lucide-react'
import { useState } from 'react'
import { Button, Logo, Row, useStore } from './components.tsx'
import { place, shareSpot, type Phone } from './phone.ts'
import { closeSheet, createStore, showSheet, toast } from './ui.ts'
/** التثبيت على الهاتف: زر حقيقي حيث يسمح المتصفح (Android)، وخطوات ظاهرة لكل جهاز */
interface Prompt extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
const offer = createStore<Prompt | null>(null)
export const installed = (): boolean => !!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
export const canInstall = (): boolean => !window.__IRAB__ && !installed() && window.top === window && !window.flutter_inappwebview
export function watchInstall(): void {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer.set(e as Prompt) })
  addEventListener('appinstalled', () => { offer.set(null); toast('ثُبّت التطبيق. افتحه من شاشة هاتفك.') })
}
const here = (): ReturnType<typeof place> => place(navigator.userAgent, navigator.maxTouchPoints > 1)
const link = (): string => location.origin + location.pathname
async function copyLink(): Promise<void> { try { await navigator.clipboard.writeText(link()); toast('نُسخ الرابط') } catch { guide(); toast('لم يُنسخ الرابط. اضغط عليه مطولًا وانسخه.') } }
type Icon = typeof Share
const Glyph = ({ icon: I, blue }: { icon: Icon; blue?: boolean }) => <span className="grid size-16 place-items-center rounded-2xl bg-secondary"><I className={blue ? 'size-8 text-[#0a7aff]' : 'size-8'} aria-hidden /></span>
/** صورة السطر كما يظهر في قائمة الهاتف */
const PhoneRow = ({ icon: I, children }: { icon: Icon; children: string }) => <span className="flex w-full items-center justify-between rounded-2xl bg-secondary px-4 py-3.5 text-[1.1rem] font-semibold">{children}<I className="size-6" aria-hidden /></span>
const Shot = ({ n, say, children }: { n: string; say: string; children: React.ReactNode }) => <li className="grid justify-items-center gap-2.5 rounded-3xl border border-border p-4 text-center"><span className="font-semibold"><span className="me-2 inline-grid size-7 place-items-center rounded-full bg-primary text-[.95rem] text-primary-foreground">{n}</span>{say}</span>{children}</li>
const Elsewhere = ({ app }: { app: string }) => <div className="grid gap-3 text-center"><p className="text-[1.1rem]">انسخ الرابط وافتحه في <b>{app}</b></p><p dir="ltr" className="select-all rounded-2xl bg-secondary p-3">{link().replace(/^https?:\/\/|\/$/g, '')}</p><Button look="main" size="wide" icon={Copy} onClick={() => void copyLink()}>انسخ الرابط</Button></div>

function Pictures({ first }: { first: Phone }) {
  const p = useStore(offer), at = here(), [phone, pick] = useState(first), mine = at.phone === phone, spot = mine && at.right ? shareSpot(navigator.userAgent) : 'dots'
  return <div className="grid gap-3">
    {!(mine && at.right) && <Elsewhere app={phone === 'ios' ? 'Safari' : 'Chrome'} />}
    {phone === 'ios' ? <ol className="grid gap-3">
        <Shot n="١" say="اضغط زر المشاركة"><span className="flex items-center gap-2">{spot === 'dots' && <><Glyph icon={Ellipsis} /><ChevronLeft className="size-5 text-muted-foreground" aria-label="ثم" /></>}<Glyph icon={Share} blue /></span></Shot>
        <Shot n="٢" say="ثم اضغط هذا السطر"><PhoneRow icon={SquarePlus}>إضافة إلى الشاشة الرئيسية</PhoneRow></Shot></ol>
      : mine && p ? <Button look="main" size="wide" icon={Download} onClick={() => void prompt(p)}>ثبّت التطبيق</Button>
      : <ol className="grid gap-3"><Shot n="١" say="اضغط النقاط الثلاث"><Glyph icon={EllipsisVertical} /></Shot><Shot n="٢" say="ثم اضغط هذا السطر"><PhoneRow icon={Download}>تثبيت التطبيق</PhoneRow></Shot></ol>}
    {phone === 'ios' && <p className="text-center text-muted-foreground">ثبّته قبل أن تكتب ملاحظاتك، فما تكتبه في Safari لا ينتقل وحده.</p>}
    <Button look="plain" size="wide" onClick={() => pick(phone === 'ios' ? 'android' : 'ios')}>{phone === 'ios' ? 'عندك هاتف Android؟' : 'عندك iPhone؟'}</Button>
    {phone === 'ios' && spot === 'bottom' && <ArrowDown className="point mx-auto size-12 text-[#0a7aff]" aria-label="زر المشاركة هنا، أسفل الشاشة" />}
  </div>
}
async function prompt(p: Prompt): Promise<void> { closeSheet(); await p.prompt(); if ((await p.userChoice).outcome === 'accepted') offer.set(null) }
/** ضغطة واحدة حيث يسمح المتصفح، وإلا فصورتان */
function install(): void { const p = offer.get(), { phone } = here(); if (p && phone !== 'ios') void prompt(p); else showSheet('ثبّت التطبيق', <Pictures first={phone ?? 'ios'} />) }
const guide = (): void => showSheet('ثبّت التطبيق', <Pictures first={here().phone ?? 'ios'} />)
export function InstallRow() { useStore(offer); return canInstall() ? <Row icon={Download} title="ثبّت التطبيق على هاتفك" sub="iPhone من Safari، وAndroid من Chrome" onClick={guide} /> : null }
export const onPhone = (): boolean => !!here().phone
export function InstallCard({ onHide }: { onHide: () => void }) {
  const p = useStore(offer), at = here(), lost = !!at.phone && !at.right, app = at.phone === 'ios' ? 'Safari' : 'Chrome'
  return canInstall() ? <section className="mt-4 rounded-3xl bg-card p-5" aria-label="تثبيت التطبيق"><div className="flex items-center gap-4"><Logo className="size-14" /><p className="flex-1"><b className="block text-[1.15rem]">{lost ? `افتحه في ${app} لتثبّته` : 'ثبّت التطبيق'}</b><span className="text-muted-foreground">{at.phone ? 'يفتح كتطبيق، ويعمل بلا إنترنت' : 'iPhone من Safari، وAndroid من Chrome'}</span></p></div>
    <Button look="main" size="wide" icon={lost ? Copy : Download} className="mt-4 min-h-15 text-[1.15rem]" onClick={() => (lost && !p ? void copyLink() : install())}>{lost && !p ? 'انسخ الرابط' : 'ثبّت'}</Button><Button look="plain" size="wide" className="mt-1" onClick={onHide}>ليس الآن</Button></section> : null
}
