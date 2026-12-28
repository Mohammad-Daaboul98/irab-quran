import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Award, Check, CircleCheck, ClipboardCheck, NotebookPen, RotateCcw, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { playVerse, tone } from './audio.ts'
import { Button, Group, Heading, LinkButton, Listen, Page, PickRow, Row, Segmented, Skeleton, Switch } from './components.tsx'
import { ar, getSura, SURAS, type Word } from './data.ts'
import { del, due, get, grade, reviewStats } from './db.ts'
import { examples, lesson, LESSONS, type Lesson } from './lessons.ts'
import { Medal, openWord, Verse, verseName } from './mushaf.tsx'
import { qc, refresh, useSetting, useTable, write } from './query.ts'
import { fromKey, fromLesson, KINDS, make, mine, type Kind, type Question, type ScopeFilter } from './quiz.ts'
import { cn, count, shuffle } from './ui.ts'

/* ---------- الدروس ---------- */
export function LessonList() {
  const done = new Map(useTable('progress').map(p => [p.id, p])), groups = [...new Set(LESSONS.map(l => l.group))]
  const mastered = [...done.values()].filter(p => p.best >= p.total).length
  return <Page title="الدروس" sub="منهج مرتّب من الصفر إلى إعراب الآيات كاملة">
    <div className="card rounded-3xl bg-card p-5"><div className="flex items-baseline justify-between gap-2"><p className="lead text-[1.1rem]">أنهيت <b className="font-semibold">{ar(done.size)}</b> من {ar(LESSONS.length)} درسًا{done.size > 0 && <span className="text-muted-foreground">، أتقنت {ar(mastered)} منها</span>}</p><span className="shrink-0 text-[.95rem] font-semibold text-gold">{ar(Math.round((done.size / LESSONS.length) * 100))}٪</span></div>
      <div className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-secondary"><div className="absolute inset-y-0 start-0 rounded-full bg-gold/35 transition-[width] duration-700" style={{ width: `${(done.size / LESSONS.length) * 100}%` }} /><div className="absolute inset-y-0 start-0 rounded-full bg-gold transition-[width] duration-700" style={{ width: `${(mastered / LESSONS.length) * 100}%` }} /></div></div>
    {groups.map(g => {
      const items = LESSONS.filter(l => l.group === g), finished = items.filter(l => done.has(l.id)).length
      return <section key={g}><Heading><span>{g}</span><span className="rounded-full bg-secondary px-2.5 py-0.5 text-[.82rem] font-semibold text-muted-foreground">{ar(finished)} / {ar(items.length)}</span></Heading><Group><ol className="lessons">{LESSONS.map((l, i) => { const p = done.get(l.id), ok = p && p.best >= p.total; return l.group === g && <li key={l.id}><Row href={`#l-${l.id}`} className={p ? 'done' : ''} lead={<Medal n={i + 1} done={!!p} partial={!!p && !ok} />} title={l.title} sub={p && `${ok ? 'أُتقن' : 'يحتاج إعادة'} · ${ar(p.best)} من ${ar(p.total)} صحيحة`} /></li> })}</ol></Group></section>
    })}
  </Page>
}
const Parsed = ({ l }: { l: Lesson }) => <div className="grid gap-3">{l.examples.map((e, i) => <figure key={i} className="ex card rounded-3xl bg-card px-5 py-4"><figcaption className="mb-2 text-[1.35rem] font-semibold">{e.text}</figcaption><Parts of={e.parts} /></figure>)}</div>
export const Parts = ({ of }: { of: [string, string][] }) => <dl className="divide-y divide-border">{of.map(([w, i], n) => <div key={n} className="grid grid-cols-[minmax(4.8rem,auto)_minmax(0,1fr)] gap-4 py-2.5"><dt className="text-[1.12rem] font-semibold">{w}</dt><dd>{i}</dd></div>)}</dl>
interface Shown { s: number; v: number; w: number; words: Word[]; text: string }
async function fromQuran(l: Lesson, offset = 0): Promise<Shown[]> {
  const verse = async (s: number, v: number): Promise<Word[]> => (await getSura(s))[v - 1]
  const notes = offset ? [] : await Promise.all(l.notes.map(async n => ({ s: n.s, v: n.v, w: 0, words: await verse(n.s, n.v), text: n.text })))
  const take = l.notes.length > 2 ? 5 : 7, found = await examples(l.find, take, offset)
  return [...notes.filter(x => x.words), ...(await Promise.all(found.map(async x => ({ s: x.s, v: x.v, w: x.w, words: await verse(x.s, x.v), text: x.word.text }))))]
}
export function LessonPage({ id }: { id: string }) {
  const l = lesson(id), [offset, setOffset] = useState(0)
  const quran = useQuery({ queryKey: ['lesson', id, offset], queryFn: () => fromQuran(l!, offset), enabled: !!l }), next = LESSONS[LESSONS.findIndex(x => x.id === id) + 1]
  const qs = useMemo(() => (l ? fromLesson(id) : []), [id, l])
  if (!l) return <Page title="لا يوجد درس بهذا الرابط" up="lessons"><LinkButton href="#lessons">كل الدروس</LinkButton></Page>
  const take = l.notes.length > 2 ? 5 : 7
  return <Page title={l.title} up="lessons" className="article">
    <p className="lead text-[1.2rem] leading-relaxed">{l.intro}</p>
    <ul className="points mt-5 grid gap-3">{l.points.map((p, i) => <li key={i}>{p}</li>)}</ul>
    <Heading>أمثلة معربة</Heading><Parsed l={l} />
    <Heading>من القرآن</Heading>
    {quran.data ? quran.data.length ? <><div className="card divide-y divide-border rounded-[2rem] bg-card px-5">{quran.data.map((x, i) => <div key={i} className="qx py-4"><Verse words={x.words} s={x.s} v={x.v} focus={x.w} />
      {!x.w && <p className="mt-1">{x.text}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2"><Listen size="sm" label="اسمع الآية" id={`v${x.s}:${x.v}`} act={() => playVerse(x.s, x.v)} />{x.w > 0 && <Button size="sm" onClick={() => void openWord(x.s, x.v, x.w)}>إعراب «{x.text}»</Button>}<a className="grid min-h-11 place-items-center px-2 text-muted-foreground" href={`#s-${x.s}-${x.v}`}>{verseName(x.s, x.v)}</a></div></div>)}</div>
      {l.find !== 'any' && <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => setOffset(o => o + take)}>أمثلة أخرى</Button>{offset > 0 && <Button look="plain" size="sm" onClick={() => setOffset(0)}>العودة للأولى</Button>}</div>}</>
      : offset > 0 ? <><p>انتهت الأمثلة الإضافية.</p><Button size="sm" className="mt-2" onClick={() => setOffset(0)}>العودة للأمثلة الأولى</Button></> : <p>افتح أي سورة من المصحف، واضغط الكلمات لترى أنواعها وإعرابها.</p> : quran.error ? <p>تعذّر تحميل الأمثلة. أغلق التطبيق وافتحه من جديد.</p> : <p className="text-muted-foreground">يجهّز الأمثلة…</p>}
    <Heading>اختبر نفسك</Heading>
    <Runner key={id} qs={qs} next={next && { href: `#l-${next.id}`, text: `الدرس التالي: ${next.title}` }} done={async (ok, total) => { const old = await get('progress', id); await write('progress', { id, best: Math.max(ok, old?.best ?? 0), total, at: Date.now() }) }} />
  </Page>
}

/* ---------- الأسئلة ---------- */
/** يشغّل مجموعة أسئلة. الخطأ يدخل المراجعة تلقائيًا */
export function Runner({ qs, done, next }: { qs: Question[]; done?: (ok: number, total: number) => void | Promise<void>; next?: { href: string; text: string } }) {
  const [n, step] = useState(0), [ok, score] = useState(0), x = qs[n]
  if (!x) return <div className="quiz result card swap rounded-[2rem] bg-card px-5 py-8 text-center" role="status">{ok === qs.length && <span className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-gold/15 text-gold"><Award className="size-8" aria-hidden /></span>}<p className="score text-[3rem] font-semibold">{ar(ok)} من {ar(qs.length)}</p><p className="text-[1.1rem]">{ok === qs.length ? 'كلها صحيحة.' : 'ما أخطأت فيه صار في المراجعة، وسيعود إليك.'}</p>
    <div className="mt-6 grid gap-2.5">{next && <LinkButton look="main" size="wide" href={next.href}>{next.text}</LinkButton>}<Button look={next ? 'soft' : 'main'} size="wide" icon={RotateCcw} onClick={() => { score(0); step(0) }}>أعد الأسئلة</Button></div></div>
  return <div className="quiz"><p className="count mb-2 text-muted-foreground">السؤال {ar(n + 1)} من {ar(qs.length)}</p><div className="mb-5 flex gap-1" aria-hidden>{qs.map((_, i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full transition-colors duration-300', i < n ? 'bg-gold' : i === n ? 'bg-foreground' : 'bg-secondary')} />)}</div>
    <Ask key={`${n}:${x.key}`} x={x} last={n + 1 >= qs.length} onNext={good => { const all = ok + (good ? 1 : 0); score(all); if (n + 1 >= qs.length) void done?.(all, qs.length); step(n + 1) }} /></div>
}
function Ask({ x, last, onNext }: { x: Question; last: boolean; onNext: (good: boolean) => void }) {
  const [good, mark] = useState<boolean | null>(null), [chosen, choose] = useState(-1), [picked, set] = useState<string[]>([]), [open, show] = useState(false), nextB = useRef<HTMLButtonElement>(null), c = x.ctx, answered = good !== null
  useEffect(() => { if (answered) nextB.current?.focus({ preventScroll: true }) }, [answered])
  const finish = (g: boolean): void => { mark(g); void grade(x.key, g).then(() => refresh('review')); void tone(g) }
  return <div className="swap">
    {c && <div className="plainink card mb-4 rounded-[2rem] bg-card px-5 py-3"><Verse words={c.words} s={c.s} v={c.v} focus={c.w} onWord={w => { if (answered) void openWord(c.s, c.v, w) }} /><span className="text-muted-foreground">{verseName(c.s, c.v)}</span></div>}
    <h3 className="mb-4 text-[1.3rem] leading-relaxed font-semibold">{x.text}</h3>
    {x.type === 'choice' && <div className="grid gap-2.5">{x.options.map((o, i) => <button key={o} type="button" aria-disabled={answered} className={cn('opt press', answered && i === x.right && 'right', answered && i === chosen && i !== x.right && 'wrong')} onClick={() => { if (answered) return; choose(i); finish(i === x.right) }}><span className="flex-1">{o}</span>{answered && i === x.right && <span className="flex items-center gap-1.5 font-semibold"><Check className="size-5" aria-hidden />الصحيح</span>}</button>)}</div>}
    {x.type === 'order' && <><p className="build card mb-3 min-h-16 rounded-2xl bg-card px-4 py-3.5 text-[1.1rem] font-semibold" aria-live="polite">{picked.join(' ') || <span className="font-normal text-muted-foreground">اضغط القطع بالترتيب</span>}</p>
      <div className="flex flex-wrap gap-2.5">{x.options.map(o => <button key={o} type="button" disabled={picked.includes(o)} className="opt press w-auto! disabled:opacity-30" onClick={() => { if (answered) return; const p = [...picked, o]; set(p); if (p.length === x.options.length) finish(p.join('|') === x.order!.join('|')) }}>{o}</button>)}</div>
      {!answered && picked.length > 0 && <Button look="plain" size="sm" icon={Undo2} className="mt-2" onClick={() => set(picked.slice(0, -1))}>تراجع</Button>}</>}
    {x.type === 'self' && (open ? <><p className="model card rounded-3xl bg-card px-5 py-4 text-[1.1rem] font-semibold">{x.why}</p>{!answered && <div className="mt-3 grid grid-cols-2 gap-2.5"><Button look="main" onClick={() => finish(true)}>عرفتها</Button><Button onClick={() => finish(false)}>لم أعرفها</Button></div>}</> : <Button look="main" size="wide" onClick={() => show(true)}>أظهر الإعراب</Button>)}
    {answered && <div className="answer swap mt-5" role="status">{x.type !== 'self' && <><p className={cn('text-[1.15rem] font-semibold', good ? 'text-good' : 'text-destructive')}>{good ? 'صحيح.' : 'ليست هذه.'}</p><p className="mt-1">{x.why}</p></>}
      <div className="mt-4 grid gap-2.5"><Button ref={nextB} look="main" size="wide" className="main" icon={last ? undefined : ArrowLeft} onClick={() => onNext(good!)}>{last ? 'النتيجة' : 'التالي'}</Button>
        <div className="flex flex-wrap gap-2">{c && <Listen size="sm" label="اسمع الآية" id={`v${c.s}:${c.v}`} act={() => playVerse(c.s, c.v)} />}{x.lesson && !good && !x.key.startsWith('lesson') && <LinkButton size="sm" href={`#l-${x.lesson}`}>راجع الدرس</LinkButton>}</div></div></div>}
  </div>
}
export const useDue = () => { useTable('review'); return useQuery({ queryKey: ['db', 'review', 'due'], queryFn: () => due() }).data ?? [] }
export const useReviewStats = () => { useTable('review'); return useQuery({ queryKey: ['db', 'review', 'stats'], queryFn: () => reviewStats() }).data }
export const TOPIC_LESSONS = LESSONS.filter(l => l.find !== 'any')
export function ScopePicker({ mode, setMode, scope, setScope, juz, setJuz, topic, setTopic }: { mode: ScopeFilter['mode']; setMode: (m: ScopeFilter['mode']) => void; scope: number; setScope: (n: number) => void; juz: number; setJuz: (n: number) => void; topic: string; setTopic: (id: string) => void }) {
  return <div className="grid gap-3">
    <div className="px-3 pt-3"><Segmented label="نطاق الأسئلة" value={mode} options={[['sura', 'سورة'], ['juz', 'جزء'], ['all', 'القرآن'], ['lesson', 'درس']]} onChange={setMode} /></div>
    {mode === 'sura' && <PickRow label="من أين الآيات؟" value={String(scope)} find="ابحث عن سورة" options={[{ value: '0', label: 'قصار السور (جزء عمّ)' }, ...SURAS.map((x, i) => ({ value: String(i + 1), label: `سورة ${x}` }))]} onChange={v => setScope(+v)} />}
    {mode === 'juz' && <PickRow label="اختر الجزء" value={String(juz)} options={Array.from({ length: 30 }, (_, i) => ({ value: String(i + 1), label: `الجزء ${ar(i + 1)}` }))} onChange={v => setJuz(+v)} />}
    {mode === 'lesson' && <PickRow label="اختر الدرس" value={topic} find="ابحث عن درس" options={TOPIC_LESSONS.map(l => ({ value: l.id, label: l.title, sub: l.group }))} onChange={setTopic} />}
    {mode === 'all' && <p className="px-4 pb-3 text-[.95rem] text-muted-foreground">أسئلة عشوائية من سور القرآن كلها.</p>}
  </div>
}
export function Practice() {
  const wait = useDue(), stats = useReviewStats(), own = useQuery({ queryKey: ['db', 'examples', 'mine'], queryFn: mine }).data
  const [kinds, setKinds] = useSetting<Kind[]>('kinds', KINDS.map(k => k.id)), [scope, setScope] = useSetting('scope', 0), [mode, setMode] = useSetting<ScopeFilter['mode']>('scopeMode', 'sura'), [juz, setJuz] = useSetting('scopeJuz', 30), [topic, setTopic] = useSetting('scopeLesson', TOPIC_LESSONS[0]?.id ?? 'fail')
  const [past] = useSetting<{ mark: number }[]>('exams', []), [qs, run] = useState<Question[] | 'wait' | null>(null)
  const begin = async (p: Promise<Question[]>): Promise<void> => { run('wait'); run(await p); scrollTo(0, 0) }
  const startReview = async (): Promise<Question[]> => {
    const resolved = await Promise.all(wait.slice(0, 20).map(async r => [r.id, await fromKey(r.id)] as const))
    const gone = resolved.filter(([, q]) => !q).map(([id]) => id)
    if (gone.length) { for (const id of gone) await del('review', id); await refresh('review') }
    return resolved.map(([, q]) => q).filter((x): x is Question => !!x)
  }
  const filter: ScopeFilter = { mode, sura: scope, juz, lesson: topic }
  const maxBox = stats?.boxes.length ? Math.max(1, ...stats.boxes) : 1
  if (qs) return <Page title="التمرين" actions={<Button look="glass" size="sm" className="h-12" onClick={() => { run(null); void qc.invalidateQueries({ queryKey: ['db', 'review'] }) }}>إنهاء التمرين</Button>}>{qs === 'wait' ? <Skeleton /> : qs.length ? <Runner qs={qs} /> : <p>لا توجد أسئلة تناسب هذا الاختيار. اختر سورة أطول أو نوعًا آخر.</p>}</Page>
  return <Page title="التمرين" sub="مراجعة متباعدة وتدريب على آيات من اختيارك">
    <Group className="mb-4"><Row href="#exam" icon={ClipboardCheck} title="امتحان الإعراب" sub={past.length ? `آخر علامة ${ar(past.at(-1)!.mark).replace('.', '٫')} من ١٠` : 'أعرب بنفسك، ونصحّح لك كل جزء، وتأخذ علامة من ١٠'} /></Group>
    {wait.length > 0 ? <section className="review night lines rounded-[2rem] p-6"><h2 className="text-[1.6rem] font-semibold">{ar(wait.length)} للمراجعة اليوم</h2><p className="mt-1 text-muted-foreground">أسئلة أخطأت فيها من قبل. كل إجابة صحيحة تبعد موعدها القادم.</p>
      {stats && stats.total > 0 && <div className="mt-4 flex gap-2" aria-label="توزيع صناديق المراجعة">{stats.boxes.map((n, i) => <div key={i} className="relative flex flex-1 flex-col items-center justify-end gap-1 overflow-hidden rounded-xl bg-white/10 pt-4 pb-1.5 text-[.82rem]"><span className="absolute inset-x-0 bottom-0 bg-gold/28 transition-[height] duration-500" style={{ height: `${Math.round((n / maxBox) * 100)}%` }} aria-hidden /><b className="relative">{ar(n)}</b><span className="relative text-muted-foreground">ص{ar(i + 1)}</span></div>)}</div>}
      <Button look="main" className="mt-4" onClick={() => void begin(startReview())}>ابدأ المراجعة</Button></section>
      : <div className="card flex items-center gap-3.5 rounded-3xl bg-card px-5 py-4"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-good/12 text-good"><CircleCheck className="size-6" aria-hidden /></span><div><p className="lead font-semibold">لا شيء للمراجعة اليوم. الأسئلة التي تخطئ فيها تظهر هنا.</p>{stats && stats.total > 0 && <p className="mt-0.5 text-[.95rem] text-muted-foreground">عندك {count(stats.total, 'سؤال واحد مجدول', 'سؤالان مجدولان', 'أسئلة مجدولة', 'سؤالًا مجدولًا')} للأيام القادمة.</p>}</div></div>}
    <Heading>تمرين جديد من القرآن</Heading>
    <Group><ScopePicker mode={mode} setMode={setMode} scope={scope} setScope={setScope} juz={juz} setJuz={setJuz} topic={topic} setTopic={setTopic} />
      {KINDS.map(k => <Row key={k.id} className="check" title={k.title} sub={k.about} end={<Switch label={k.title} checked={kinds.includes(k.id)} onChange={v => { const x = v ? [...kinds, k.id] : kinds.filter(y => y !== k.id); if (x.length) setKinds(x) }} />} />)}</Group>
    <Button look="main" size="wide" className="mt-4" onClick={() => void begin(make([...kinds], scope, 10, filter))}>ابدأ ١٠ أسئلة</Button>
    <Heading>أمثلتي</Heading>
    <Group>{own?.length ? <Row icon={NotebookPen} label="اختبرني فيها" title="اختبرني فيها" sub={`عندك ${count(own.length, 'كلمة واحدة معربة', 'كلمتان معربتان', 'كلمات معربة', 'كلمة معربة')} من كتابتك`} onClick={() => void begin(mine().then(a => shuffle(a).slice(0, 10)))} /> : <Row icon={NotebookPen} title="أضف مثالًا" sub="اكتب جملة وأعربها بنفسك، وتصير تمرينًا هنا" href="#book-examples" />}</Group>
  </Page>
}
