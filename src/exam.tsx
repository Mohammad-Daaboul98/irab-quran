import { ArrowLeft, Award, Check, ChevronDown, Minus, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { playVerse, tone } from './audio.ts'
import { Button, Group, Heading, LinkButton, Listen, Page, Segmented, Skeleton } from './components.tsx'
import { ar, getSura } from './data.ts'
import { grade } from './db.ts'
import { check, choices, LABEL, makeExam, mark, reviewKeys, slotsFor, type Checked, type Item, type Slot } from './exam.ts'
import { ScopePicker, TOPIC_LESSONS } from './learn.tsx'
import { lesson } from './lessons.ts'
import { openWord, Verse, verseName } from './mushaf.tsx'
import { refresh, useSetting } from './query.ts'
import type { ScopeFilter } from './quiz.ts'
import { cn, count } from './ui.ts'
export interface Past { at: number; mark: number; missed?: string[] }
const num = (n: number): string => ar(n).replace('.', '٫')
type Answers = Partial<Record<Slot, string>>
interface Done { x: Item; parts: Checked[] }

export function Exam() {
  const [scope, setScope] = useSetting('scope', 0), [mode, setMode] = useSetting<ScopeFilter['mode']>('scopeMode', 'sura'), [juz, setJuz] = useSetting('scopeJuz', 30), [topic, setTopic] = useSetting('scopeLesson', TOPIC_LESSONS[0]?.id ?? 'fail')
  const [len, setLen] = useSetting('examLen', 5), [past, setPast] = useSetting<Past[]>('exams', []), [items, run] = useState<Item[] | 'wait' | null>(null), [done, add] = useState<Done[]>([])
  const filter: ScopeFilter = { mode, sura: scope, juz, lesson: topic }
  const begin = async (): Promise<void> => { add([]); run('wait'); run(await makeExam(scope, len, filter)); scrollTo(0, 0) }
  if (items === 'wait') return <Page title="امتحان الإعراب" up="quiz"><Skeleton /></Page>
  if (items?.length) {
    const next = (d: Done): void => {
      const all = [...done, d]; add(all); scrollTo(0, 0)
      if (all.length === items.length) {
        const flat = all.flatMap(q => q.parts), missed = flat.filter(p => p.verdict === 'wrong').map(p => p.lesson).filter(Boolean)
        setPast([...past, { at: Date.now(), mark: mark(flat), ...(missed.length && { missed }) }].slice(-60))
      }
    }
    return <Page title="امتحان الإعراب" up="quiz">{done.length < items.length ? <Question key={items[done.length].key} x={items[done.length]} n={done.length} total={items.length} onNext={next} /> : <Result done={done} again={() => void begin()} />}</Page>
  }
  return <Page title="امتحان الإعراب" up="quiz">
    <section className="night lines rounded-[2rem] p-6"><h2 className="text-[1.5rem] leading-snug font-semibold">أعرب {count(len, 'كلمة واحدة', 'كلمتين', 'كلمات', 'كلمة')} بنفسك</h2><p className="mt-2 text-muted-foreground">حدّد نوع كل كلمة وموقعها وحالتها وعلامتها. يصحّح لك التطبيق كل جزء وحده، ثم يعطيك علامة من ١٠.</p>
      <Button look="main" className="mt-5 w-full" onClick={() => void begin()}>ابدأ الامتحان</Button></section>
    {items && <p className="mt-4">لا توجد كلمات تكفي في هذا النطاق. اختر سورة أطول أو نطاقًا أوسع.</p>}
    <Group className="mt-4">
      <div className="px-3 pt-3"><Segmented label="عدد كلمات الامتحان" value={len} options={[[5, '٥ كلمات'], [10, '١٠ كلمات'], [15, '١٥ كلمة']]} onChange={setLen} /></div>
      <ScopePicker mode={mode} setMode={setMode} scope={scope} setScope={setScope} juz={juz} setJuz={setJuz} topic={topic} setTopic={setTopic} />
    </Group>
    {past.length > 0 && <Marks past={past} />}
    <p className="mt-5 px-2 text-[.95rem] text-muted-foreground">الكلمات التي إعرابها غير مؤكد في المصدر لا تدخل الامتحان. وحين تختلف كتب الإعراب بين موقعين متقاربين، كالنعت والبدل، لا يُحسب عليك الجزء.</p>
  </Page>
}
/** آخر العلامات، والأحدث في جهة النهاية، مع أكثر الدروس حاجة للمراجعة */
function Marks({ past }: { past: Past[] }) {
  const last = past.slice(-10), best = Math.max(...past.map(p => p.mark))
  const tally = new Map<string, number>()
  for (const p of past) for (const id of p.missed ?? []) tally.set(id, (tally.get(id) ?? 0) + 1)
  const weak = [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, n]) => ({ l: lesson(id), n })).filter((x): x is { l: NonNullable<ReturnType<typeof lesson>>; n: number } => !!x.l)
  const barColor = (m: number): string => (m >= 8 ? 'bg-good' : m >= 5 ? 'bg-gold' : 'bg-destructive/80')
  return <><Heading>علاماتك</Heading><div className="marks card rounded-3xl bg-card p-5"><div className="flex justify-between"><p>آخر علامة <b className="text-[1.3rem]">{num(past.at(-1)!.mark)}</b></p><p>أعلى علامة <b className="text-[1.3rem]">{num(best)}</b></p></div>
    <ol className="mt-4 flex items-end gap-2 border-b border-border pb-1">{last.map(p => <li key={p.at} className="flex flex-1 flex-col items-center gap-1 text-[.82rem]"><span className="text-muted-foreground">{num(p.mark)}</span><span className={cn('w-full max-w-9 rounded-t-lg transition-[height] duration-500', barColor(p.mark))} style={{ height: `${Math.max(p.mark * 0.55, 0.3)}rem` }} aria-hidden /></li>)}</ol>
    {weak.length > 0 && <div className="mt-5"><p className="mb-2.5 text-[.95rem] font-semibold text-muted-foreground">أكثر ما يحتاج مراجعة</p><div className="flex flex-wrap gap-2">{weak.map(({ l, n }) => <LinkButton key={l.id} size="sm" href={`#l-${l.id}`}>{l.title} ({ar(n)})</LinkButton>)}</div></div>}
  </div></>
}
const Icon = ({ v }: { v: Checked['verdict'] }) => (v === 'right' ? <Check className="size-6 text-good" aria-label="صحيح" /> : v === 'near' ? <Minus className="size-6 text-gold" aria-label="لم يُحسب" /> : <X className="size-6 text-destructive" aria-label="خطأ" />)
function Question({ x, n, total, onNext }: { x: Item; n: number; total: number; onNext: (d: Done) => void }) {
  const [a, set] = useState<Answers>({}), [open, show] = useState<Slot | null>('type'), [parts, judge] = useState<Checked[] | null>(null), nextB = useRef<HTMLButtonElement>(null)
  const slots = slotsFor(a.type), ready = !!a.type && slots.every(k => a[k])
  useEffect(() => { if (parts) nextB.current?.focus({ preventScroll: true }) }, [parts])
  const choose = (slot: Slot, value: string): void => {
    // تغيير النوع أو الحالة يغيّر الخيارات التي بعده، فنمسح ما لم يعد مناسبًا
    const b: Answers = slot === 'type' && value !== a.type ? { type: value } : { ...a, [slot]: value }
    if (slot === 'state' && b.sign && !choices('sign', b).includes(b.sign)) delete b.sign
    set(b); show(slotsFor(b.type).find(k => !b[k]) ?? null)
  }
  const correct = (): void => {
    const p = check(x, a); judge(p); show(null); void tone(p.every(q => q.verdict !== 'wrong'))
    void getSura(x.s).then(sura => Promise.all(reviewKeys(sura, x, p).map(k => grade(k, false)))).then(() => refresh('review'))
  }
  const bad = parts?.filter(p => p.verdict === 'wrong').length ?? 0
  return <div className="exam swap"><p className="count mb-2 text-muted-foreground">الكلمة {ar(n + 1)} من {ar(total)}</p><div className="mb-5 flex gap-1" aria-hidden>{Array.from({ length: total }, (_, i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full transition-colors duration-300', i < n ? 'bg-gold' : i === n ? 'bg-foreground' : 'bg-secondary')} />)}</div>
    <div className="plainink card mb-4 rounded-[2rem] bg-card px-5 py-3"><Verse words={x.words} s={x.s} v={x.v} focus={x.w} onWord={w => { if (parts) void openWord(x.s, x.v, w) }} /><span className="text-muted-foreground">{verseName(x.s, x.v)}</span></div>
    <h2 className="mb-3 text-[1.3rem] leading-relaxed font-semibold">أعرب <span className="quran-face text-[1.7rem] font-normal">{x.text}</span>{x.text !== x.whole && <> من <span className="quran-face text-[1.7rem] font-normal">{x.whole}</span></>}</h2>
    {!parts ? <><div className="group-list overflow-hidden rounded-3xl bg-card">{slots.map(k => <div key={k} data-slot={k}>
      <button type="button" className="row flex min-h-14 w-full items-center gap-3 px-4 text-start" aria-expanded={open === k} onClick={() => show(open === k ? null : k)}>
        <span className="flex flex-1 items-center gap-2 text-muted-foreground">{a[k] && <Check className="size-4 text-good" aria-hidden />}{LABEL[k]}</span>
        <b className={cn(!a[k] && 'font-normal text-muted-foreground')}>{a[k] ?? 'اختر'}</b>
        <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', open === k && 'rotate-180')} aria-hidden />
      </button>
      {open === k && <div className="swap flex flex-wrap gap-2 px-4 pt-3 pb-4">{choices(k, a).map(o => <button key={o} type="button" aria-pressed={a[k] === o} className={cn('pickone press min-h-11 rounded-full px-4', a[k] === o ? 'bg-primary font-semibold text-primary-foreground' : 'bg-secondary')} onClick={() => choose(k, o)}>{o}</button>)}</div>}</div>)}</div>
      <div className="mt-4 grid gap-2"><Button look="main" size="wide" disabled={!ready} onClick={correct}>صحّح إعرابي</Button>{!ready && <Button look="plain" size="sm" onClick={correct}>لا أعرف الباقي، صحّح</Button>}</div></>
      : <div role="status"><p className={cn('mb-3 text-[1.15rem] font-semibold', bad ? 'text-destructive' : 'text-good')}>{bad ? `${count(bad, 'غلط في جزء واحد', 'غلط في جزأين', 'أجزاء غلط', 'جزءًا غلط')}` : 'إعرابك صحيح.'}</p>
        <Corrections parts={parts} /><p className="card mt-3 rounded-3xl bg-card px-4 py-3.5"><span className="text-muted-foreground">الإعراب كاملًا: </span>{x.full}.</p>
        <div className="mt-4 grid gap-2.5"><Button ref={nextB} look="main" size="wide" className="main" icon={n + 1 >= total ? undefined : ArrowLeft} onClick={() => onNext({ x, parts })}>{n + 1 >= total ? 'علامتي' : 'الكلمة التالية'}</Button><Listen size="sm" className="justify-self-start" label="اسمع الآية" id={`v${x.s}:${x.v}`} act={() => playVerse(x.s, x.v)} /></div></div>}
  </div>
}
const Corrections = ({ parts }: { parts: Checked[] }) => <ul className="fixes group-list overflow-hidden rounded-3xl bg-card">{parts.map(p => <li key={p.slot} data-verdict={p.verdict} className="flex gap-3 px-4 py-3.5"><span className="pt-0.5"><Icon v={p.verdict} /></span><div className="flex-1"><p><span className="text-muted-foreground">{LABEL[p.slot]}: </span>{p.verdict === 'wrong' ? <span className="text-destructive">{p.mine || 'لم تجب'}</span> : <b>{p.right}</b>}</p>
  {p.verdict === 'wrong' && <p className="mt-0.5">الصحيح: <b>{p.right}</b></p>}{p.verdict === 'near' && <p className="mt-0.5">اخترت «{p.mine}»، وتختلف فيه كتب الإعراب، فلم يُحسب عليك.</p>}
  {p.verdict !== 'right' && <p className="mt-0.5 text-muted-foreground">{p.why}</p>}</div></li>)}</ul>
function Result({ done, again }: { done: Done[]; again: () => void }) {
  const all = done.flatMap(d => d.parts), m = mark(all), wrong = done.filter(d => d.parts.some(p => p.verdict === 'wrong')), n = all.filter(p => p.verdict === 'wrong').length
  return <div className="result swap"><section className="night lines rounded-[2rem] px-6 py-8 text-center" role="status">{m >= 8 && <span className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-gold/20 text-gold"><Award className="size-8" aria-hidden /></span>}<p className="score text-[3.4rem] leading-none font-semibold">{num(m)}<span className="text-[1.5rem] text-muted-foreground"> من ١٠</span></p>
    <p className="mt-4 text-[1.1rem]">{n ? `${count(n, 'عندك غلطة واحدة', 'عندك غلطتان', 'غلطات', 'غلطة')}. هذه هي، ومع كل واحدة سببها ودرسها.` : 'كل إعرابك صحيح.'}</p></section>
    {wrong.map(d => { const bad = d.parts.filter(p => p.verdict === 'wrong'), ls = [...new Set(bad.map(p => p.lesson))].map(lesson).filter(l => !!l); return <section key={d.x.key} className="mt-5"><h2 className="mb-2 flex items-baseline justify-between gap-3 px-1"><span className="quran-face text-[1.7rem] font-normal">{d.x.text}</span><span className="text-[.95rem] text-muted-foreground">{verseName(d.x.s, d.x.v)}</span></h2>
      <Corrections parts={bad} /><div className="mt-2.5 flex flex-wrap gap-2">{ls.map(l => <LinkButton key={l.id} size="sm" href={`#l-${l.id}`}>درس {l.title}</LinkButton>)}<Button size="sm" look="plain" onClick={() => void openWord(d.x.s, d.x.v, d.x.w)}>الإعراب كاملًا</Button></div></section> })}
    <div className="mt-6 grid gap-2.5"><Button look="main" size="wide" icon={RotateCcw} onClick={again}>امتحان جديد</Button><LinkButton size="wide" href="#quiz">إلى التمرين</LinkButton></div></div>
}
