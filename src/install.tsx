import { Download, Share, Smartphone, SquarePlus } from 'lucide-react'
import { Button, Row, useStore } from './components.tsx'
import { createStore, showSheet, toast } from './ui.ts'
/** التثبيت على الهاتف: زر حقيقي حيث يسمح المتصفح (Android)، وخطوات مصورة على iPhone */
interface Prompt extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
const offer = createStore<Prompt | null>(null)
export const installed = (): boolean => !!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
export const canInstall = (): boolean => !window.__IRAB__ && !installed() && window.top === window && !window.flutter_inappwebview
const apple = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
export function watchInstall(): void {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer.set(e as Prompt) })
  addEventListener('appinstalled', () => { offer.set(null); toast('ثُبّت التطبيق. افتحه من شاشة هاتفك.') })
}
const Step = ({ icon: Icon, children }: { icon: typeof Share; children: React.ReactNode }) => <li className="flex items-center gap-4 rounded-3xl bg-secondary/60 p-4"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-card"><Icon className="size-6" aria-hidden /></span><span className="text-[1.08rem]">{children}</span></li>
const Guide = () => <div className="grid gap-4">
  <ol className="grid gap-2.5">{apple() ? <><Step icon={Share}>افتح هذه الصفحة في Safari واضغط زر <b>المشاركة</b>. إن لم تجده فاضغط النقاط الثلاث أولًا.</Step><Step icon={SquarePlus}>اختر <b>إضافة إلى الشاشة الرئيسية</b>، واترك «فتح كتطبيق ويب» مفعّلًا.</Step><Step icon={Smartphone}>اضغط <b>إضافة</b>، ثم افتح «إعراب» من شاشة هاتفك مرة وأنت متصل.</Step></>
    : <><Step icon={Smartphone}>افتح هذه الصفحة في Chrome واضغط النقاط الثلاث في الأعلى.</Step><Step icon={Download}>اختر <b>تثبيت التطبيق</b> أو <b>إضافة إلى الشاشة الرئيسية</b>، ثم وافق.</Step></>}</ol>
  {apple() && <p className="rounded-3xl bg-secondary/60 p-4"><b>ثبّته قبل أن تكتب ملاحظاتك.</b> التطبيق المثبّت على iPhone له ذاكرة منفصلة عن Safari. إن كان عندك ملاحظات هنا، فاحفظ نسخة احتياطية من الإعدادات، ثم استعدها داخل التطبيق المثبّت.</p>}
</div>
export async function install(): Promise<void> {
  const p = offer.get()
  if (!p) { showSheet('ثبّت التطبيق على هاتفك', <Guide />); return }
  await p.prompt(); if ((await p.userChoice).outcome === 'accepted') offer.set(null)
}
export function InstallRow() { useStore(offer); return canInstall() ? <Row icon={Download} title="ثبّت التطبيق" sub="أيقونة على هاتفك، وشاشة كاملة، ويعمل بلا إنترنت" onClick={() => void install()} /> : null }
export function InstallCard({ onHide }: { onHide: () => void }) {
  useStore(offer)
  return canInstall() ? <div className="mt-4 rounded-3xl bg-card p-5"><div className="flex items-center gap-4"><span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-night text-night-foreground"><Download className="size-6" aria-hidden /></span><p className="flex-1"><b className="block text-[1.1rem]">ثبّته على هاتفك</b><span className="text-muted-foreground">يفتح كتطبيق، ويعمل بلا إنترنت</span></p></div><div className="mt-4 flex gap-2.5"><Button look="main" className="flex-1" onClick={() => void install()}>ثبّت</Button><Button look="plain" onClick={onHide}>ليس الآن</Button></div></div> : null
}
