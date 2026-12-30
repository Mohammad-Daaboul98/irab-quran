import { TAFSIR } from './tafsir.tsx'
import { useQuery } from '@tanstack/react-query'
import { DatabaseBackup, FileText, FileUp, ClipboardPaste, Copy, NotebookPen, Plus, ShieldCheck, Type, UserRound, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { canSave, dropGuestSaved, dropSaved, initAudio, player, savedGuestList, savedList } from './audio.ts'
import { Area, ask, Button, Confirm, Group, Heading, Input, LinkButton, Logo, Page, pickReciter, Row, SearchBox, Segmented, Switch, useStore } from './components.tsx'
import { ar, COUNTS, plain, SURAS } from './data.ts'
import { del, dropReviewPrefix, durable, exportAll, importAll, uid, type Example, type Mark as MarkRow, type Note } from './db.ts'
import { InstallRow } from './install.tsx'
import { dropFonts, dropRiwaya, mushafCacheStats } from './pages.ts'
import { markOf, MISSING, RIWAYAT, riwayaOf } from './riwaya.ts'
import { Parts } from './learn.tsx'
import { VoiceRows } from './listen.tsx'
import { noteFor, Verse, verseName } from './mushaf.tsx'
import { erase, qc, refresh, setSetting, useSetting, useSura, useTable, write } from './query.ts'
import { closeSheet, cn, copyText, showSheet, toast } from './ui.ts'
declare global { interface Window { flutter_inappwebview?: { callHandler(name: string, ...a: unknown[]): Promise<unknown> } } }
const when = (t: number): string => new Date(t).toLocaleDateString('ar-u-nu-arab', { day: 'numeric', month: 'long' })
const Empty = ({ children }: { children: string }) => <div className="empty mt-4 rounded-[2rem] bg-card px-6 py-11 text-center text-muted-foreground"><span className="mx-auto mb-3.5 grid size-14 place-items-center rounded-2xl bg-secondary/85 text-primary ring-1 ring-border/60"><NotebookPen className="size-7" strokeWidth={1.6} aria-hidden /></span><p className="mx-auto max-w-[26rem] leading-relaxed">{children}</p></div>
const card = 'card mt-3 rounded-3xl bg-card px-5 py-4'

export function Book({ tab }: { tab: string }) {
  const nCount = useTable('notes').length, mCount = useTable('marks').length, eCount = useTable('examples').length
  const tabs: [string, string, number][] = [['notes', 'ملاحظاتي', nCount], ['marks', 'علاماتي', mCount], ['examples', 'أمثلتي', eCount]], i = tabs.findIndex(t => t[0] === tab)
  return <Page title="دفتري" sub="ملاحظاتك وعلاماتك وأمثلتك المعربة في مكان واحد">
    <nav className="tabs relative mb-4 flex rounded-2xl bg-secondary p-1" aria-label="أقسام الدفتر"><span aria-hidden className="absolute inset-y-1 start-1 w-[calc((100%-.5rem)/3)] rounded-xl bg-card shadow-sm transition-transform duration-300 ease-out" style={{ transform: `translateX(${i * -100}%)` }} />{tabs.map(([k, t, cnt]) => <a key={k} href={`#book-${k}`} aria-current={k === tab ? 'page' : undefined} className={cn('relative flex min-h-12 flex-1 items-center justify-center gap-1.5', k === tab && 'font-semibold')}>{t}{cnt > 0 && <span className="rounded-full bg-secondary/90 px-1.5 py-0.5 text-[.75rem] font-normal text-muted-foreground">{ar(cnt)}</span>}</a>)}</nav>
    {tab === 'marks' ? <Marks /> : tab === 'examples' ? <Examples /> : <Notes />}
  </Page>
}
function Notes() {
  const all = [...useTable('notes')].sort((a, b) => b.at - a.at), [q, setQ] = useState(''), k = plain(q)
  const n = k ? all.filter(x => plain(x.text).includes(k) || (x.ref && plain(verseName(...(x.ref.split(':').map(Number) as [number, number]))).includes(k))) : all
  return <><Button look="main" size="wide" icon={Plus} onClick={() => noteFor('')}>ملاحظة جديدة</Button>
    {all.length > 3 && <SearchBox value={q} onChange={setQ} label="ابحث في ملاحظاتك" className="mt-3" />}
    {n.length ? n.map(x => { const [s, v] = x.ref.split(':').map(Number); return <article key={x.id} className={card}><p className="wrap-anywhere whitespace-pre-wrap text-[1.08rem]">{x.text}</p><div className="mt-2 flex flex-wrap items-center gap-1 text-muted-foreground">{x.ref && <LinkButton size="sm" href={`#s-${s}-${v}`}>{verseName(s, v)}</LinkButton>}<span className="me-auto px-2">{when(x.at)}</span><Button look="plain" size="sm" onClick={() => ask('عدّل الملاحظة', x.text, text => void write('notes', { ...x, text }))}>عدّل</Button><Confirm label="احذف" sure="اضغط مرة ثانية للحذف" act={() => void erase('notes', x.id)} /></div></article> }) : <Empty>{k ? 'لا ملاحظات تطابق البحث.' : 'لا ملاحظات بعد. اكتب واحدة من هنا، أو من أي آية في المصحف.'}</Empty>}</>
}
function Mark({ id, name }: { id: string; name?: string }) {
  const { s, v, r } = markOf(id), words = useSura(s).data?.[v - 1]
  // نص الآية هنا نص حفص، فلا نعرضه تحت علامة في رواية أخرى
  if (r !== 'hafs') return <article className={card}>{name && <h3 className="text-[1.15rem] font-semibold">{name}</h3>}<p className="text-muted-foreground">رواية {riwayaOf(r).name}</p><div className="mt-2 flex items-center justify-between"><LinkButton size="sm" href={`#r-${r}-${s}-${v}`}>{verseName(s, v)}</LinkButton><Button look="plain" size="sm" onClick={() => void erase('marks', id)}>أزل العلامة</Button></div></article>
  return words ? <article className={card}>{name && <h3 className="text-[1.15rem] font-semibold">{name}</h3>}<Verse words={words} s={s} v={v} /><div className="mt-2 flex items-center justify-between"><LinkButton size="sm" href={`#r-hafs-${s}-${v}`}>{verseName(s, v)}</LinkButton><Button look="plain" size="sm" onClick={() => void erase('marks', id)}>أزل العلامة</Button></div></article> : null
}
function Marks() {
  const all = [...useTable('marks')].sort((a, b) => b.at - a.at), [q, setQ] = useState(''), k = plain(q)
  const m = k ? all.filter(x => { const { s, v, r } = markOf(x.id); return plain(x.name ?? '').includes(k) || plain(verseName(s, v)).includes(k) || plain(riwayaOf(r).name).includes(k) }) : all
  return all.length ? <>{all.length > 3 && <SearchBox value={q} onChange={setQ} label="ابحث في علاماتك" className="mb-1" />}{m.length ? m.map(x => <Mark key={x.id} id={x.id} name={x.name} />) : <Empty>لا علامات تطابق البحث.</Empty>}</> : <Empty>لا علامات بعد. اضغط رمز العلامة تحت أي آية في المصحف لتجدها هنا.</Empty>
}
function Examples() {
  const all = [...useTable('examples')].sort((a, b) => b.at - a.at), [q, setQ] = useState(''), k = plain(q)
  const e = k ? all.filter(x => plain(x.text).includes(k) || x.parts.some(p => plain(p.i).includes(k))) : all
  const remove = async (id: string): Promise<void> => {
    await erase('examples', id)
    await dropReviewPrefix(`mine:${id}:`)
    await refresh('review')
  }
  return <><Button look="main" size="wide" icon={Plus} onClick={() => edit()}>مثال جديد</Button>
    {all.length > 3 && <SearchBox value={q} onChange={setQ} label="ابحث في أمثلتك" className="mt-3" />}
    {e.length ? e.map(x => <article key={x.id} className={card}><h3 className="text-[1.3rem] font-semibold">{x.text}</h3><Parts of={x.parts.map(p => [p.w, p.i || 'لم تكتب إعرابها بعد'])} /><div className="flex justify-end"><Button look="plain" size="sm" onClick={() => edit(x)}>عدّل</Button><Confirm label="احذف" sure="اضغط مرة ثانية للحذف" act={() => void remove(x.id)} /></div></article>) : <Empty>{k ? 'لا أمثلة تطابق البحث.' : 'اكتب جملة، وأعرب كلماتها واحدة واحدة. ثم اختبر نفسك فيها من صفحة التمرين.'}</Empty>}</>
}
const edit = (old?: Example): void => showSheet(old ? 'عدّل المثال' : 'مثال جديد', <Editor old={old} />)
function Editor({ old }: { old?: Example }) {
  const [text, type] = useState(old?.text ?? '')
  const [said, say] = useState<Record<number, string>>(() => Object.fromEntries(old?.parts.map((p, i) => [i, p.i]) ?? []))
  const words = text.trim().split(/\s+/).filter(Boolean)
  const done = async (): Promise<void> => {
    if (!words.length) return
    const id = old?.id ?? uid(), parts = words.map((w, i) => ({ w, i: (said[i] ?? '').trim() }))
    await write('examples', { id, text: text.trim(), parts, at: old?.at ?? Date.now() })
    if (old) {
      let dropped = false
      for (let i = 0; i < old.parts.length; i++) {
        if (i >= parts.length || !parts[i].i || parts[i].w !== old.parts[i].w) { await del('review', `mine:${old.id}:${i}`); dropped = true }
      }
      if (dropped) await refresh('review')
    }
    closeSheet(); toast('حُفظ المثال')
  }
  return <div className="grid gap-4"><label className="grid gap-1.5 font-semibold">الجملة<Input value={text} onChange={e => type(e.target.value)} placeholder="مثال: قرأَ الطالبُ الدرسَ" className="font-normal" /></label>{words.map((w, i) => <label key={i} className="grid gap-1.5 font-semibold">{w}<Area rows={2} value={said[i] ?? ''} onChange={e => say({ ...said, [i]: e.target.value })} aria-label={`إعراب ${w} (${ar(i + 1)})`} className="font-normal" /></label>)}<Button look="main" size="wide" disabled={!words.length} onClick={() => void done()}>حفظ</Button></div>
}

/* ---------- الإعدادات ---------- */
export function applyLook(theme: string, size: number, glass: string): void {
  const r = document.documentElement, dark = theme === 'dark' || (theme === 'auto' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  if (theme === 'auto') delete r.dataset.theme; else r.dataset.theme = theme
  r.style.setProperty('--qs', String(size))
  // الأجهزة الضعيفة تأخذ سطحًا سادة بدل الزجاج، فيبقى التمرير سريعًا
  const weak = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 3
  r.dataset.glass = glass === 'off' || (glass === 'auto' && weak) ? 'off' : 'on'
  const color = theme === 'sepia' ? '#f4ede0' : dark ? '#06100d' : '#ecf1ed'
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', color))
}
export function useLook(): void {
  const [theme] = useSetting('theme', 'auto'), [size] = useSetting('size', 1), [glass] = useSetting('glass', 'auto')
  useEffect(() => { const f = (): void => applyLook(theme, size, glass), m = window.matchMedia?.('(prefers-color-scheme: dark)'); f(); m?.addEventListener('change', f); return () => m?.removeEventListener('change', f) }, [theme, size, glass])
}
const Block = ({ title, children }: { title: string; children: React.ReactNode }) => <div className="px-4 py-3.5"><div className="mb-2.5 font-semibold">{title}</div>{children}</div>
function findGuestVoice(base: string) {
  for (const rw of RIWAYAT) for (const v of rw.voices) if (v.base === base) return { rw, v }
  return null
}
export function Settings() {
  const [name, setName] = useSetting('name', ''), [theme, setTheme] = useSetting('theme', 'auto'), [size, setSize] = useSetting('size', 1), [glass, setGlass] = useSetting('glass', 'auto'), [tones, setTones] = useSetting('tones', true)
  const [lastBackup] = useSetting('lastBackup', 0)
  const notes = useTable('notes'), marks = useTable('marks'), exs = useTable('examples')
  const { reciter } = useStore(player), kept = useQuery({ queryKey: ['saved', 'list'], queryFn: savedList }).data ?? [], guestKept = useQuery({ queryKey: ['saved', 'guest'], queryFn: savedGuestList }).data ?? []
  const cacheStats = useQuery({ queryKey: ['mushaf-stats'], queryFn: mushafCacheStats }).data
  const est = useQuery({ queryKey: ['storage-est'], queryFn: async () => (await navigator.storage?.estimate?.()) ?? null }).data
  const sample = useSura(112).data?.[0], file = useRef<HTMLInputElement>(null)
  const safe = useQuery({ queryKey: ['persisted'], queryFn: async () => (await navigator.storage?.persisted?.()) ?? false }).data
  const take = async (t: string): Promise<void> => { try { const n = await importAll(t); await qc.invalidateQueries(); await initAudio(); toast(`استُعيد ${ar(n)} سطر`) } catch (e) { toast((e as Error).message) } }
  const totalUser = notes.length + marks.length + exs.length
  const needBackup = totalUser >= 5 && (!lastBackup || Date.now() - lastBackup > 30 * 86_400_000)
  const estMb = est?.usage ? (est.usage / 1048576).toFixed(1) : ''
  return <Page title="الإعدادات" up="home">
    <Group><InstallRow /><Row icon={UserRound} title="اسمك" end={<input id="nm" value={name} onChange={e => setName(e.target.value.trimStart())} autoComplete="off" aria-label="اسمك" placeholder="اكتبه هنا" className="min-h-11 w-1/2 rounded-xl bg-secondary px-3 outline-none focus:ring-2 focus:ring-ring" />} /></Group>
    <Heading>المظهر</Heading>
    <Group><Block title="الألوان"><Segmented label="الألوان" value={theme} options={[['auto', 'تلقائي'], ['light', 'فاتح'], ['sepia', 'ورقي'], ['dark', 'داكن']]} onChange={setTheme} /></Block>
      <Block title="حجم خط القرآن"><div className="flex items-center gap-4"><Type className="size-4 text-muted-foreground" aria-hidden /><input id="sz" type="range" min=".8" max="2" step=".1" value={size} aria-label="حجم خط القرآن" onChange={e => setSize(+e.target.value)} className="size-range flex-1" /><Type className="size-7 text-muted-foreground" aria-hidden /></div>{sample && <div className="mt-3 rounded-2xl bg-secondary/55 px-4 py-3 text-center ring-1 ring-border/70"><Verse words={sample} s={112} v={1} /></div>}</Block>
      <Block title="الزجاج"><Segmented label="الزجاج" value={glass} options={[['auto', 'تلقائي'], ['on', 'شفاف'], ['off', 'سادة']]} onChange={setGlass} /></Block></Group>
    <Heading>الصوت</Heading>
    <Group><Row icon={Volume2} title="القارئ" label="القارئ" value={reciter.name} onClick={pickReciter} /><VoiceRows /><Row title="نغمة الصح والخطأ" sub="نغمة قصيرة بعد كل جواب في التمارين" end={<Switch label="نغمة الصح والخطأ" checked={tones} onChange={setTones} />} />
      {kept.map(k => <Row key={`${k.r.id}:${k.s}`} className="flex-wrap" title={`${SURAS[k.s - 1]}، ${k.r.name}`} sub={`${k.n < COUNTS[k.s - 1] ? 'غير مكتملة، ' : 'محفوظة، '}${ar(k.mb.toFixed(1))} ميغابايت`} end={<Confirm label="احذف الصوت" sure="اضغط مرة ثانية للحذف" act={() => void dropSaved(k.r, k.s).then(() => qc.invalidateQueries({ queryKey: ['saved'] }))} />} />)}
      {guestKept.map(k => { const info = findGuestVoice(k.base); return <Row key={k.url} className="flex-wrap" title={`${SURAS[k.s - 1]}، ${info ? `${info.v.name} (${info.rw.short})` : 'رواية أخرى'}`} sub={`محفوظة، ${ar(k.mb.toFixed(1))} ميغابايت`} end={<Confirm label="احذف الصوت" sure="اضغط مرة ثانية للحذف" act={() => void dropGuestSaved(k.base, k.s, info?.v.read).then(() => { void qc.invalidateQueries({ queryKey: ['saved'] }); void qc.invalidateQueries({ queryKey: ['saved-guest'] }) })} />} /> })}</Group>
    {!kept.length && !guestKept.length && <p className="mt-2 px-4 text-[.95rem] text-muted-foreground">{canSave() ? 'لتسمع سورة بلا إنترنت: افتحها من المصحف واضغط «احفظ صوت السورة».' : 'حفظ الصوت على الجهاز غير متاح في هذه النسخة، والاستماع يحتاج إلى إنترنت.'}</p>}
    <p className="mt-2 px-4 text-[.95rem] text-muted-foreground">الكلمة وحدها وسماع إعرابها من تسجيل كلمات واحد، مهما كان القارئ الذي تختاره.</p>
    {(estMb || (cacheStats && (cacheStats.fonts > 0 || cacheStats.riwayat.length > 0))) && <>
      <Heading>التخزين على الجهاز</Heading>
      <Group>
        {estMb && <Row title="المساحة المستخدمة" sub={`نحو ${ar(estMb)} ميغابايت على هذا الجهاز`} />}
        {cacheStats && cacheStats.fonts > 0 && <Row className="flex-wrap" title="خطوط صفحات المصحف (QCF4)" sub={`${ar(cacheStats.fonts)} من ${ar(48)} ملفًا، ${ar(cacheStats.fontMb.toFixed(1))} ميغابايت`} end={<Confirm label="امسح الخطوط" sure="اضغط مرة ثانية للمسح" act={() => void dropFonts().then(() => { void qc.invalidateQueries({ queryKey: ['mushaf-stats'] }); void qc.invalidateQueries({ queryKey: ['kept'] }); void qc.invalidateQueries({ queryKey: ['storage-est'] }); toast('مُسحت خطوط المصحف المحفوظة') })} />} />}
        {cacheStats?.riwayat.map(rw => <Row key={rw.id} className="flex-wrap" title={`رواية ${riwayaOf(rw.id).short}`} sub={`${ar(rw.mb.toFixed(1))} ميغابايت`} end={<Confirm label="امسح الرواية" sure="اضغط مرة ثانية للمسح" act={() => void dropRiwaya(rw.id).then(() => { qc.removeQueries({ queryKey: ['riwaya', rw.id] }); void qc.invalidateQueries({ queryKey: ['mushaf-stats'] }); void qc.invalidateQueries({ queryKey: ['storage-est'] }); toast(`مُسحت رواية ${riwayaOf(rw.id).short}`) })} />} />)}
      </Group>
    </>}
    <Heading>بياناتك</Heading>
    <Group><Row icon={DatabaseBackup} title="احفظ نسخة" sub={lastBackup ? `آخر نسخة: ${when(lastBackup)}` : 'ملاحظاتك وعلاماتك ونتائجك في ملف واحد'} onClick={() => void backup()} /><Row icon={FileText} title="تصدير الملاحظات والأمثلة (نص)" sub="ملف نصي واضح للقراءة أو المشاركة" onClick={() => void exportMarkdown(notes, marks, exs)} /><Row icon={FileUp} title="استعد من ملف" onClick={() => file.current?.click()} /><Row icon={ClipboardPaste} title="استعد من نص منسوخ" onClick={() => ask('الصق النسخة هنا', '', t => void take(t))} />{durable && safe && <Row icon={ShieldCheck} title="تخزين دائم مفعّل" sub="المتصفح لن يمسح بياناتك ليوفر مساحة" />}</Group>
    <input ref={file} type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) await take(await f.text()); e.target.value = '' }} />
    {needBackup && <p className="mt-2 rounded-2xl border border-gold px-4 py-3 text-[.95rem]">عندك {ar(totalUser)} عنصرًا محفوظًا ولم تحفظ نسخة احتياطية مؤخرًا. يُنصح بحفظ نسخة حتى لا تضيع بياناتك.</p>}
    <p className="mt-2 px-4 text-[.95rem] text-muted-foreground">{durable ? 'ملاحظاتك وتقدمك محفوظة على هذا الجهاز فقط. احفظ نسخة قبل أن تغيّر الهاتف أو تحذف التطبيق.' : 'هذا المتصفح لا يسمح بالحفظ الدائم هنا، وما تكتبه يضيع عند إغلاق الصفحة. احفظ نسخة قبل أن تغلق.'}</p>
    <Heading>عن التطبيق</Heading>
    <div className="flex items-center gap-5 rounded-3xl bg-card p-5"><Logo className="size-24" /><p className="flex-1"><b className="block text-[1.25rem]">إعراب</b><span className="text-muted-foreground">الشعار مصحف فوقه ضمة، وعلى صفحتيه خطوط الحالات الأربع كما تراها تحت الكلمات: الرفع والنصب والجر والجزم.</span></p></div>
    <Heading>المصادر</Heading>
    <ul className="points grid gap-3 rounded-3xl bg-card px-5 py-4">
      <li>نص القرآن: مشروع تنزيل <Ext to="https://tanzil.net" /> عبر مشروع quran-text من Quran Academy، ومرجعه نص مجمع الملك فهد. لم يُغيَّر النص.</li>
      <li>صفحات المصحف: مصحف المدينة ١٤٤١هـ من مجمع الملك فهد لطباعة المصحف الشريف <Ext to="https://qurancomplex.gov.sa" />، بخط عثمان طه. خط الصفحات QCF4 من مشروع quran-qcf4 <Ext to="https://github.com/MohamadHajjRabee/quran-qcf4" />، يحمّله جهازك من مصدره ولا يعيد التطبيق نشره. وحتى يصل الخط تظهر الأسطر نفسها بخط المجمع العادي.</li>
      <li>الإعراب: Quranic Treebank من NoorBayan، وهو مبني على Quranic Arabic Corpus <Ext to="https://corpus.quran.com" />. المصدر يعطي رموزًا، والتطبيق يصوغها جملًا عربية بقواعد ثابتة.</li>
      <li>التلاوات وصوت الكلمات: من Quran Foundation <Ext to="https://quran.com" />، وتسجيلات الحصري وأيمن سويد من EveryAyah <Ext to="https://everyayah.com" />، ووديع اليمني من MP3Quran <Ext to="https://mp3quran.net" /> عبر خوادمها. الحقوق للقراء الكرام وأصحاب التسجيلات، والتطبيق لا يعيد نشرها.</li>
      <li>الروايات الأخرى: نص كل رواية وخطها وصفحاتها من مجمع الملك فهد <Ext to="https://qurancomplex.gov.sa" /> كما نشرها، بلا تغيير. نص قنبل منشور آيةً آية، فأسطره موزّعة على مواضع مصحف البزي، وهي المواضع نفسها في المصحفين. وأرقام الآيات المقابلة في حفص يحسبها التطبيق بمطابقة الكلمات.</li>
      <li>تلاوات الروايات الأخرى: من MP3Quran <Ext to="https://mp3quran.net" />، تُسمع من خوادمهم ولا يعيد التطبيق نشرها. وبقي من القراءات السبع {MISSING}: لم نجد لها نصًا منشورًا من جهة معروفة.</li>
      <li>التفسير: {TAFSIR.name}، {TAFSIR.by}، من موسوعة القرآن الكريم <Ext to="https://quranenc.com" />، الإصدار {TAFSIR.version}. النص كما نشروه بلا أي تغيير.</li>
      <li>علامة الإعراب (الضمة، الواو، وغيرهما) يحسبها التطبيق من شكل الكلمة وحالتها في المصدر.</li>
      <li>حيث لا يذكر المصدر موقع الكلمة أو يناقض نفسه تجد تنبيهًا، ولا يكمله التطبيق من عنده. وثلاث كلمات صُحّحت يدويًا، ومكتوب عندها ذلك.</li>
      <li>الدروس والأمثلة العامة كُتبت لهذا التطبيق على القواعد المشهورة، ولم يراجعها مختص.</li>
      <li>الخطوط: Amiri Quran وIBM Plex Sans Arabic، برخصة OFL.</li></ul>
  </Page>
}
const Ext = ({ to }: { to: string }) => <a href={to} rel="noreferrer" target="_blank" className="underline underline-offset-4">{to.slice(8)}</a>
async function deliverText(text: string, name: string, mime: string, msg: string): Promise<void> {
  if (window.flutter_inappwebview) { try { await window.flutter_inappwebview.callHandler('saveBackup', text, name); toast(msg); return } catch { /* نعرض النص للنسخ */ } }
  else if (window.top === window) {
    const f = new File([text], name, { type: mime })
    // على الهاتف لوح المشاركة أسهل: احفظ في الملفات أو أرسله لنفسك
    if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return } catch (e) { if ((e as Error).name === 'AbortError') return } }
    const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); toast(msg); return
  }
  showSheet('انسخ هذا النص واحفظه', <div className="grid gap-4"><Area id="copy" defaultValue={text} rows={6} readOnly aria-label="نص النسخة" /><Button look="main" size="wide" icon={Copy} onClick={() => void copyText(text, 'نُسخ النص')}>انسخ</Button></div>)
}
async function backup(): Promise<void> {
  const text = JSON.stringify(await exportAll()), name = `irab-${new Date().toISOString().slice(0, 10)}.json`
  setSetting('lastBackup', Date.now())
  await deliverText(text, name, 'application/json', 'نزّل المتصفح ملف النسخة')
}
async function exportMarkdown(notes: Note[], marks: MarkRow[], exs: Example[]): Promise<void> {
  if (!notes.length && !marks.length && !exs.length) { toast('لا توجد ملاحظات أو علامات أو أمثلة لتصديرها'); return }
  const out: string[] = ['# دفتري في إعراب', '']
  if (notes.length) {
    out.push('## ملاحظاتي', '')
    for (const n of [...notes].sort((a, b) => b.at - a.at)) {
      const ref = n.ref ? ` (${verseName(...(n.ref.split(':').map(Number) as [number, number]))})` : ''
      out.push(`- ${n.text}${ref}`)
    }
    out.push('')
  }
  if (marks.length) {
    out.push('## علاماتي', '')
    for (const m of [...marks].sort((a, b) => b.at - a.at)) {
      const { s, v, r } = markOf(m.id)
      out.push(`- ${m.name ? `${m.name}: ` : ''}${verseName(s, v)}${r !== 'hafs' ? ` (رواية ${riwayaOf(r).short})` : ''}`)
    }
    out.push('')
  }
  if (exs.length) {
    out.push('## أمثلتي', '')
    for (const e of [...exs].sort((a, b) => b.at - a.at)) {
      out.push(`### ${e.text}`, ...e.parts.map(p => `- **${p.w}**: ${p.i || '—'}`), '')
    }
  }
  await deliverText(out.join('\n'), `irab-notes-${new Date().toISOString().slice(0, 10)}.md`, 'text/markdown;charset=utf-8', 'صُدّر الدفتر بصيغة نصية')
}
