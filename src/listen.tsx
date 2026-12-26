import { AudioLines, CircleHelp } from 'lucide-react'
import { playIrab, onMute } from './audio.ts'
import { Button, pick, Row, useStore } from './components.tsx'
import type { Sura } from './data.ts'
import { setSetting } from './query.ts'
import { closeSheet, showSheet, toast } from './ui.ts'
import { hush, pickVoice, primeVoice, speak, voice, voices } from './voice.ts'
/** سماع الإعراب: القارئ يقول الكلمة وصوت الجهاز يشرحها. وحين لا صوت عربي على الجهاز نقول ذلك بوضوح ونشرح كيف يُضاف */
const SAMPLE = 'مبتدأ، مرفوع وعلامة رفعه الضمة الظاهرة'
const Step = ({ children }: { children: React.ReactNode }) => <li className="rounded-3xl bg-secondary/60 p-4 text-[1.05rem]">{children}</li>
function Help() {
  const apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent), android = /Android/.test(navigator.userAgent), own = !!(window as { flutter_inappwebview?: unknown }).flutter_inappwebview
  return <div className="grid gap-4">
    <p>الشرح يقرؤه صوت الجهاز، ولم نجد عليه صوتًا عربيًا. تلاوة القرّاء تعمل كما هي، والإعراب مكتوب تحت كل كلمة.</p>
    <ol className="grid gap-2.5">{own ? <Step>هذه النسخة تعمل داخل تطبيق آخر، وعليه أن يوفّر الصوت العربي. افتح إعراب في المتصفح لتسمع الشرح.</Step>
      : apple ? <><Step>افتح إعدادات الجهاز، ثم <b>تسهيلات الاستخدام</b>، ثم <b>المحتوى المنطوق</b>، ثم <b>الأصوات</b>.</Step><Step>اختر <b>العربية</b> ونزّل أي صوت، ثم ارجع إلى التطبيق.</Step></>
        : android ? <><Step>افتح إعدادات الهاتف وابحث عن <b>تحويل النص إلى كلام</b>.</Step><Step>من إعدادات محرك Google اختر <b>تثبيت البيانات الصوتية</b>، ثم <b>العربية</b>، ثم ارجع إلى التطبيق.</Step></>
          : <><Step>أضف اللغة العربية مع صوتها من إعدادات اللغة والكلام في جهازك.</Step><Step>أغلق المتصفح وافتحه من جديد.</Step></>}</ol>
    <Button look="main" onClick={() => { closeSheet(); test() }}>جرّب الصوت</Button>
  </div>
}
const help = (): void => showSheet('لا يوجد صوت عربي على جهازك', <Help />)
function test(): void {
  if (voices.get().state === 'none') { setTimeout(help, 350); return }
  hush(); speak(SAMPLE, 1, ok => { if (!ok) help() })
}
onMute(help)
export function listenIrab(sura: Sura, s: number, v: number, w = 0, rest = false): void { if (voices.get().state === 'none') help(); else playIrab(sura, s, v, w, rest) }
/** سطر الإعدادات: اختيار صوت الشرح وتجربته */
export function VoiceRows() {
  const { state, list } = useStore(voices), now = voice()?.name
  const choose = (): void => pick('صوت شرح الإعراب', now ?? '', list.map(v => ({ value: v.name, label: v.name, sub: v.localService ? 'يعمل بلا إنترنت' : 'يحتاج إلى إنترنت' })), n => { pickVoice(n); setSetting('voice', n); primeVoice(); test() })
  if (state === 'none') return <Row icon={CircleHelp} title="لا يوجد صوت عربي لشرح الإعراب" sub="اضغط لترى كيف تضيفه إلى جهازك" onClick={help} />
  return <>{list.length > 1 && <Row title="صوت شرح الإعراب" value={now} onClick={choose} />}<Row icon={AudioLines} title="جرّب صوت الشرح" sub="صوت آلي من جهازك، والقرآن بصوت القرّاء فقط" onClick={() => { toast('مثال على صوت الشرح'); test() }} /></>
}
