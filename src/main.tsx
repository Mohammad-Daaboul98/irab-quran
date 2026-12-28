import '@fontsource/amiri-quran/arabic-400.css'
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css'
import '@fontsource/ibm-plex-sans-arabic/arabic-600.css'
import '@fontsource/ibm-plex-sans-arabic/latin-400.css'
import './style.css'
import { QueryClientProvider } from '@tanstack/react-query'
import { BookOpenText, ChevronsUpDown, GraduationCap, House, ListChecks, Mic, Pause, Play, Repeat, Settings2, SkipBack, SkipForward, Timer, X, NotebookPen } from 'lucide-react'
import { Component, StrictMode, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { initAudio, jump, player, playRange, playVerse, progress, seekTo, setRate, setRepeat, setRepeatCount, setSleep, showsBar, stop, toggle } from './audio.ts'
import { Book, applyLook, Settings, useLook } from './book.tsx'
import { Button, Group, LinkButton, Listen, Page, pick, pickReciter, Row, Segmented, SheetHost, ToastHost, useStore } from './components.tsx'
import { ar, COUNTS, SURAS } from './data.ts'
import { durable, openDb, setting } from './db.ts'
import { Exam, type Past } from './exam.tsx'
import { InstallCard, onPhone, watchInstall } from './install.tsx'
import { LessonList, LessonPage, Practice, useDue, useReviewStats } from './learn.tsx'
import { Mushaf } from './leaf.tsx'
import { juzOf, LAST } from './pages.ts'
import { own, riwayaOf, useRiwaya } from './riwaya.ts'
import { LESSONS } from './lessons.ts'
import { Irab, Legend, openVerse, openWord, Reader, SOURCE, SuraList, SyntaxVerse, verseName } from './mushaf.tsx'
import { loadSettings, qc, useSetting, useSura, useTable } from './query.ts'
import { cn, count, route, sheet, showSheet, TABS, toast } from './ui.ts'

const DAILY: [number, number][] = [[1, 5], [112, 1], [110, 1], [94, 5], [108, 1], [103, 2], [97, 1], [87, 1], [55, 60], [20, 114], [93, 5], [96, 1], [99, 7], [113, 1], [95, 4], [114, 1], [1, 2], [23, 1], [26, 80], [36, 58], [39, 36], [53, 39], [54, 17], [55, 13], [57, 3], [61, 13], [68, 4], [76, 9], [89, 27], [91, 9], [94, 6]]
const RING_LEN = 2 * Math.PI * 15
function StudyStrip({ rwId }: { rwId: string }) {
  const rows = useTable('progress'), wait = useDue(), stats = useReviewStats()
  const [past] = useSetting<Past[]>('exams', []), [savedPage] = useSetting(own('page', rwId), 1)
  const mastered = rows.filter(p => p.best >= p.total).length
  const pct = LESSONS.length ? Math.min(1, rows.length / LESSONS.length) : 0
  const lastExam = past.at(-1), bestExam = past.length ? Math.max(...past.map(p => p.mark)) : null
  const pageNum = Math.min(Math.max(Number(savedPage) || 1, 1), LAST)
  const fmtMark = (n: number): string => ar(n).replace('.', '٫')
  return <section className="study-strip mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4" aria-label="ملخص تقدمك">
    <a href="#lessons" className="study-tile press flex items-center gap-2.5 rounded-3xl bg-card px-3.5 py-3">
      <svg className="study-ring size-10 shrink-0 -rotate-90" viewBox="0 0 36 36" aria-hidden>
        <circle className="ring-track" cx="18" cy="18" r="15" />
        <circle className="ring-fill" cx="18" cy="18" r="15" strokeDasharray={RING_LEN} strokeDashoffset={RING_LEN * (1 - pct)} />
      </svg>
      <span className="min-w-0"><b className="block text-[1.05rem] leading-tight">{ar(rows.length)}/{ar(LESSONS.length)}</b><span className="block truncate text-[.85rem] text-muted-foreground">{mastered ? `أتقنت ${ar(mastered)}` : 'الدروس'}</span></span>
    </a>
    <a href="#quiz" className="study-tile press grid content-center rounded-3xl bg-card px-3.5 py-3">
      <b className={cn('text-[1.25rem] leading-tight', wait.length > 0 ? 'text-gold' : 'text-good')}>{ar(wait.length)}</b>
      <span className="truncate text-[.85rem] text-muted-foreground">{wait.length ? 'للمراجعة اليوم' : stats?.total ? `مجدولة: ${ar(stats.total)}` : 'المراجعة'}</span>
    </a>
    <a href="#exam" className="study-tile press grid content-center rounded-3xl bg-card px-3.5 py-3">
      <b className="text-[1.25rem] leading-tight">{lastExam ? <>{fmtMark(lastExam.mark)}<span className="text-[.85rem] font-normal text-muted-foreground">/١٠</span></> : '—'}</b>
      <span className="truncate text-[.85rem] text-muted-foreground">{bestExam !== null ? `الأعلى ${fmtMark(bestExam)}` : 'امتحان الإعراب'}</span>
    </a>
    <a href="#mushaf" className="study-tile press grid content-center rounded-3xl bg-card px-3.5 py-3">
      <b className="text-[1.15rem] leading-tight">ص {ar(pageNum)}</b>
      <span className="truncate text-[.85rem] text-muted-foreground">الجزء {ar(juzOf(pageNum))}</span>
    </a>
  </section>
}
function Home() {
  const rw = useRiwaya(), [name] = useSetting('name', ''), [last] = useSetting(own('last', rw.id), ''), [hidden, hide] = useSetting('noinstall', false), wait = useDue(), done = new Set(useTable('progress').map(p => p.id)), next = LESSONS.find(l => !done.has(l.id))
  const [s, v] = DAILY[new Date().getDate() - 1] ?? [1, 5], words = useSura(s).data?.[v - 1], [w, focus] = useState(1), [ls, lv] = last.split(':').map(Number)
  return <Page title={name ? `أهلًا ${name}` : 'إعراب'} logo ready={!!words} className="home" actions={<LinkButton look="glass" size="icon" icon={Settings2} aria-label="الإعدادات" href="#settings" />}>
    {!hidden && onPhone() && <div className="mb-4"><InstallCard onHide={() => hide(true)} /></div>}
    {words && <section className="hero night lines overflow-hidden rounded-[2rem] px-5 pt-5 pb-4">
      <p className="text-muted-foreground">آية اليوم، {verseName(s, v)}</p>
      <SyntaxVerse words={words} s={s} v={v} focus={w} onWord={focus} className="hero-verse my-2" />
      <Legend className="mb-2 text-[.95rem]" />
      <div key={w} className="swap min-h-36 border-t border-border" aria-live="polite"><Irab word={words[w - 1]} at={`${s}:${v}:${w}`} onRef={(fv, fw) => { if (fv === v) focus(fw); else void openWord(s, fv, fw) }} /></div>
      <p className="source text-[.92rem] text-muted-foreground">مصدر الإعراب: {SOURCE}</p>
      <div className="mt-3 grid grid-cols-2 gap-2.5"><Listen look="main" label="اسمع الآية" icon={Play} id={`v${s}:${v}`} act={() => playVerse(s, v)} /><Button look="glass" onClick={() => void openVerse(s, v)}>إعراب الآية</Button></div>
    </section>}
    {!hidden && !onPhone() && <InstallCard onHide={() => hide(true)} />}
    <StudyStrip rwId={rw.id} />
    <Group className="mt-4">
      {SURAS[ls - 1] ? <Row href="#mushaf" icon={BookOpenText} title="تابع القراءة" sub={rw.id === 'hafs' ? `${verseName(ls, lv)} من ${ar(COUNTS[ls - 1])}` : `${verseName(ls, lv)}، رواية ${rw.short}`} /> : <Row href="#mushaf" icon={BookOpenText} title="افتح المصحف" sub="صفحات المصحف كما في المطبوع" />}
      {next ? <Row href={`#l-${next.id}`} icon={GraduationCap} title={done.size ? 'الدرس التالي' : 'ابدأ أول درس'} sub={`${next.title}، ${ar(done.size)} من ${ar(LESSONS.length)} منجزة`} /> : <Row href="#lessons" icon={GraduationCap} title="أنهيت كل الدروس" sub="ارجع إلى أي درس متى شئت" />}
      <Row href="#quiz" icon={ListChecks} title={wait.length ? 'المراجعة' : 'التمرين'} sub={wait.length ? `${count(wait.length, 'سؤال واحد ينتظرك', 'سؤالان ينتظرانك', 'أسئلة تنتظرك', 'سؤالًا ينتظرك')} اليوم` : 'أسئلة جديدة من القرآن'} />
    </Group>
    {!durable && <p className="mt-4 rounded-3xl border border-destructive px-5 py-4">المتصفح لا يسمح بالحفظ الدائم هنا، وما تكتبه يضيع عند إغلاق الصفحة.</p>}
  </Page>
}
function screen(hash: string): ReactNode {
  const m = /^s-(\d+)(?:-(\d+))?$/.exec(hash)
  if (m && +m[1] >= 1 && +m[1] <= 114) return <Reader key={m[1]} s={+m[1]} at={Math.min(+(m[2] ?? 0), COUNTS[+m[1] - 1])} />
  if (hash.startsWith('l-')) return <LessonPage id={hash.slice(2)} />
  const a = /^a-(\d+)-(\d+)$/.exec(hash), page = /^page-(\d+)$/.exec(hash)
  if (a && +a[1] >= 1 && +a[1] <= 114) return <Mushaf ayah={[+a[1], Math.min(Math.max(+a[2], 1), COUNTS[+a[1] - 1])]} />
  const other = /^r-([a-z]+)-(\d+)-(\d+)$/.exec(hash)
  if (other && +other[2] >= 1 && +other[2] <= 114) return <Mushaf key={hash} spot={{ r: riwayaOf(other[1]).id, s: +other[2], v: Math.max(+other[3], 1) }} />
  if (page) return <Mushaf page={Math.min(Math.max(+page[1], 1), LAST)} />
  if (hash === 'mushaf') return <Mushaf />
  if (hash === 'index') return <SuraList />
  if (hash === 'lessons') return <LessonList />
  if (hash === 'quiz') return <Practice />
  if (hash === 'exam') return <Exam />
  if (hash.startsWith('book')) return <Book tab={hash.slice(5) || 'notes'} />
  if (hash === 'settings') return <Settings />
  return <Home />
}
class Guard extends Component<{ children: ReactNode }, { e: Error | null }> {
  state = { e: null as Error | null }
  static getDerivedStateFromError = (e: Error): { e: Error } => ({ e })
  render(): ReactNode { return this.state.e ? <Page title="لم تُفتح هذه الصفحة"><p>{this.state.e.message}. أغلق التطبيق وافتحه من جديد. إن كانت هذه أول مرة فاتصل بالإنترنت مرة واحدة.</p></Page> : this.props.children }
}

/* ---------- شريط الأقسام والمشغّل ---------- */
const NAV: [string, typeof House][] = [['الرئيسية', House], ['المصحف', BookOpenText], ['الدروس', GraduationCap], ['التمرين', ListChecks], ['دفتري', NotebookPen]]
const section = (h: string): number => (/^(s-|a-|r-|page-|index$)/.test(h) ? 1 : /^l-/.test(h) ? 2 : h === 'exam' ? 3 : Math.max(TABS.indexOf(h.split('-')[0]), 0))
function TabBar({ hash }: { hash: string }) {
  const at = section(hash)
  return <nav className="tabbar glass" aria-label="أقسام التطبيق"><span className="lens" aria-hidden style={{ '--i': at } as React.CSSProperties} />{NAV.map(([t, Icon], i) => <a key={t} href={`#${TABS[i]}`} aria-current={i === at ? 'page' : undefined}><Icon className="size-6.5" strokeWidth={i === at ? 2.3 : 1.8} aria-hidden /><span>{t}</span></a>)}</nav>
}
const name = (t: { s: number; v: number; basmala?: boolean; whole?: boolean }): string => (t.whole ? SURAS[t.s - 1] : t.basmala ? `${SURAS[t.s - 1]}، البسملة` : `${SURAS[t.s - 1]}، آية ${ar(t.v)}`)
const fmtTime = (s: number): string => { const t = Math.max(0, Math.floor(s)), m = Math.floor(t / 60), r = t % 60; return ar(`${m}:${String(r).padStart(2, '0')}`) }
function SeekBar() {
  const { cur, dur } = useStore(progress)
  if (!(dur > 0)) return null
  return <div dir="ltr" className="grid gap-1 px-1"><input type="range" min={0} max={dur} step={0.5} value={Math.min(cur, dur)} aria-label="موضع التلاوة" className="seek-range w-full accent-primary" onChange={e => seekTo(+e.target.value)} /><div className="flex justify-between text-[.85rem] text-muted-foreground"><span>{fmtTime(cur)}</span><span>{fmtTime(dur)}</span></div></div>
}
function MiniPlayer() {
  const p = useStore(player), t = p.track
  if (!t || !showsBar(p)) return null
  return <div className="player glass" role="region" aria-label="مشغّل التلاوة">
    <button type="button" className="min-w-0 flex-1 ps-2 text-start" onClick={() => showSheet('التلاوة', <FullPlayer />)}><b className="block truncate font-semibold">{name(t)}</b><span className="block truncate text-[.92rem]">{t.text ?? (t.w ? 'من تسجيل الكلمات' : p.reciter.name)}</span></button>
    <Button look="plain" size="icon" className="text-foreground!" icon={p.on ? Pause : Play} aria-label={p.on ? 'إيقاف مؤقت' : 'تشغيل'} onClick={toggle} />
    <Button look="plain" size="icon" className="text-foreground! [&_svg]:-scale-x-100" icon={SkipForward} aria-label="التالية" disabled={!p.next} onClick={() => jump(1)} />
    <Button look="plain" size="icon" className="text-foreground!" icon={X} aria-label="أغلق المشغّل" onClick={stop} />
  </div>
}
function FullPlayer() {
  const p = useStore(player), t = p.track, [showRange, setShowRange] = useState(!!p.range)
  const [from, setFrom] = useState(p.range?.from ?? t?.v ?? 1), [to, setTo] = useState(p.range?.to ?? Math.min((t?.v ?? 1) + 4, COUNTS[(t?.s ?? 1) - 1] ?? 1))
  const sleepLabel = p.sleepSura ? 'نهاية السورة' : p.sleepUntil > Date.now() ? `${ar(Math.max(1, Math.ceil((p.sleepUntil - Date.now()) / 60_000)))} د` : 'متوقف'
  const pickSleep = (): void => pick('مؤقت إيقاف التلاوة', p.sleepSura ? 'sura' : '0', [
    { value: '0', label: 'إيقاف المؤقت' }, { value: 'sura', label: 'نهاية السورة' },
    { value: '15', label: '١٥ دقيقة' }, { value: '30', label: '٣٠ دقيقة' }, { value: '60', label: '٦٠ دقيقة' },
  ], v => setSleep(v === 'sura' ? 'sura' : +v))
  return <div className="grid gap-5 pb-2 text-center">
    <div className="night lines rounded-[2rem] px-5 py-7"><p className="text-[1.7rem] font-semibold">{t ? name(t) : 'توقفت التلاوة'}</p><p className="mt-1 text-muted-foreground">{t?.text ?? p.reciter.name}</p>{p.range && <p className="mt-1 text-[.92rem] text-gold">تكرار الآيات {ar(p.range.from)} إلى {ar(p.range.to)}</p>}{p.key.startsWith('i') && <p className="mt-3 text-[.92rem] text-muted-foreground">الكلمة من تسجيل الكلمات، والشرح بصوت آلي من جهازك</p>}</div>
    {t && !t.text && <SeekBar />}
    <div dir="ltr" className="flex items-center justify-center gap-6"><Button size="icon" className="size-15!" icon={SkipBack} aria-label="الآية السابقة" disabled={!p.prev} onClick={() => jump(-1)} /><Button look="main" size="icon" className="size-20! text-[1.5rem]" icon={p.on ? Pause : Play} aria-label={p.on ? 'إيقاف مؤقت' : 'تشغيل'} disabled={!t} onClick={toggle} /><Button size="icon" className="size-15!" icon={SkipForward} aria-label="الآية التالية" disabled={!p.next} onClick={() => jump(1)} /></div>
    {!p.key.startsWith('i') && <div className="grid gap-2.5">
      <Button look={p.repeat ? 'main' : 'soft'} icon={Repeat} aria-pressed={p.repeat} onClick={() => setRepeat(!p.repeat)}>{t?.whole ? 'كرّر السورة' : 'كرّر الآية'}</Button>
      {p.repeat && <div className="flex justify-center gap-2" role="group" aria-label="عدد التكرار">{[[0, '∞'], [3, '٣×'], [5, '٥×'], [10, '١٠×']].map(([n, l]) => <button key={n} type="button" aria-pressed={p.repeatCount === n} onClick={() => setRepeatCount(n as number)} className={cn('press min-h-10 min-w-13 rounded-full px-3 text-[.95rem]', p.repeatCount === n ? 'bg-primary font-semibold text-primary-foreground' : 'bg-secondary')}>{l}</button>)}</div>}
      {t && !p.guest && !t.w && <>
        <Button look="plain" size="sm" className="justify-self-center" onClick={() => setShowRange(!showRange)}>{showRange ? 'إخفاء تكرار المقطع' : 'تكرار مقطع (من آية إلى آية)'}</Button>
        {showRange && <div className="grid grid-cols-2 gap-2.5 rounded-2xl bg-secondary/60 p-3 text-start">
          <label className="grid gap-1 text-[.9rem]">من آية<input type="number" min={1} max={COUNTS[t.s - 1]} value={from} onChange={e => setFrom(+e.target.value || 1)} className="min-h-11 rounded-xl bg-card px-3 outline-none focus:ring-2 focus:ring-ring" /></label>
          <label className="grid gap-1 text-[.9rem]">إلى آية<input type="number" min={1} max={COUNTS[t.s - 1]} value={to} onChange={e => setTo(+e.target.value || 1)} className="min-h-11 rounded-xl bg-card px-3 outline-none focus:ring-2 focus:ring-ring" /></label>
          <Button look="main" size="sm" className="col-span-2" onClick={() => playRange(t.s, from, to)}>ابدأ التكرار</Button>
        </div>}
      </>}
    </div>}
    <Segmented label="السرعة" value={p.rate} options={[[1.25, 'أسرع'], [1, 'عادية'], [0.75, 'أبطأ'], [0.5, 'بطيئة جدًا']]} onChange={setRate} />
    <Group className="bg-secondary/60!"><Row icon={Mic} title="القارئ" value={p.reciter.name} end={p.guest ? undefined : <ChevronsUpDown className="size-4.5 text-muted-foreground" aria-hidden />} onClick={p.guest ? undefined : pickReciter} /><Row icon={Timer} title="مؤقت إيقاف التلاوة" value={sleepLabel} onClick={pickSleep} /></Group>
  </div>
}
/** أثناء القراءة يختفي الشريط عند النزول ويعود عند الصعود */
function useTuck(hash: string): boolean {
  const [tuck, set] = useState(false)
  useEffect(() => {
    set(false); if (!hash.startsWith('s-')) return
    let y = scrollY
    const f = (): void => { const d = scrollY - y; if (Math.abs(d) < 24) return; set(d > 0 && scrollY > 260); y = scrollY }
    addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f)
  }, [hash])
  return tuck
}
function App() {
  const { hash, move } = useStore(route), leafy = /^(mushaf$|a-|r-|page-)/.test(hash), tuck = useTuck(hash) || leafy, bar = showsBar(useStore(player)), open = useStore(sheet)?.open
  useLook()
  return <>
    <main id="main" className={cn(bar && 'with-player', leafy && 'leafy')} inert={open || undefined}><div key={hash.startsWith('book') ? 'book' : hash} className={`screen ${move}`}><Guard key={hash}>{screen(hash)}</Guard></div></main>
    <div className={cn('dock', tuck && 'tuck')}><MiniPlayer /><TabBar hash={hash} /></div>
    <SheetHost /><ToastHost />
  </>
}

/* ---------- البداية، والعمل بلا إنترنت، والتحديث ---------- */
function offline(): void {
  if (!import.meta.env.PROD || window.__IRAB__ || !('serviceWorker' in navigator)) return
  let asked = false
  const ready = (w: ServiceWorker | null): void => { if (w) toast('وصلت نسخة أحدث من التطبيق. بياناتك تبقى كما هي.', { label: 'حدّث', run: () => { asked = true; w.postMessage('update') } }) }
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload() })
  navigator.serviceWorker.register('./sw.js').then(r => {
    if (r.waiting && navigator.serviceWorker.controller) ready(r.waiting)
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(r.waiting) }) })
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && navigator.onLine) r.update().catch(() => undefined) })
  }, () => undefined)
}
async function start(): Promise<void> {
  watchInstall()
  await openDb(); await Promise.all([loadSettings(), initAudio()])
  applyLook(await setting('theme', 'auto'), await setting('size', 1), await setting('glass', 'auto'))
  createRoot(document.getElementById('app')!).render(<StrictMode><QueryClientProvider client={qc}><App /></QueryClientProvider></StrictMode>)
  offline()
}
void start()
