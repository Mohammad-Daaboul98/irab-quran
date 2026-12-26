import { useQuery } from '@tanstack/react-query'
import { AudioLines, Bookmark, BookOpenText, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Download, ListOrdered, Mic, Palette, Play, SquarePen, StickyNote } from 'lucide-react'
import { memo, startTransition, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { canSave, isSaved, player, playFrom, playVerse, playWord, playWords, saveSura, stop } from './audio.ts'
import { Button, Group, Listen, Page, pickReciter, Row, SearchBox, Switch, useStore, ask, Heading } from './components.tsx'
import { listenIrab } from './listen.tsx'
import { ar, COUNTS, plain, SURAS, type Seg, type Sura, type Word } from './data.ts'
import { uid } from './db.ts'
import { irabWord, morph, POS_AR, tint } from './irab.ts'
import { lessonsFor } from './lessons.ts'
import { erase, qc, setSetting, suraQuery, useSetting, useSura, useTable, write } from './query.ts'
import { own, useRiwaya, useRiwayaPack } from './riwaya.ts'
import { countIn } from './pages.ts'
import { findRef, search } from './search.ts'
import { TafsirFold } from './tafsir.tsx'
import { cn, go, showSheet, toast, verses } from './ui.ts'

export const SOURCE = 'Quranic Treebank'
const BASMALA = 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِیمِ'
const LEGEND: [string, string][] = [['r', 'مرفوع'], ['n', 'منصوب'], ['j', 'مجرور'], ['z', 'مجزوم'], ['b', 'مبني'], ['h', 'حرف']]
export const verseName = (s: number, v: number): string => `${SURAS[s - 1]} ${ar(v)}`
export const Legend = ({ className }: { className?: string }) => <ul className={cn('legend flex flex-wrap gap-x-5 gap-y-1', className)} aria-label="معنى الخطوط تحت الكلمات">{LEGEND.map(([k, t]) => <li key={k}><span className={`w t-${k}`}>{t}</span></li>)}</ul>

/** كلمات آية قابلة للضغط. مستمع واحد للآية كلها، فالسور الطويلة تبقى خفيفة */
export const Verse = memo(function Verse({ words, s, v, focus = 0, onWord, className }: { words: Word[]; s: number; v: number; focus?: number; onWord?: (w: number) => void; className?: string }) {
  const press = (e: MouseEvent): void => { const b = (e.target as Element).closest<HTMLElement>('.w'); if (b) (onWord ?? (w => void openWord(s, v, w)))(+b.dataset.i!) }
  return <p className={cn('quran', className)} lang="ar" data-ref={`${s}:${v}`} onClick={press}>{words.map((w, i) => [<button key={i} type="button" data-i={i + 1} className={`w t-${tint(w)}${focus === i + 1 ? ' focus' : ''}`}>{w.text}</button>, ' '])}</p>
})
/** المقطع مع «أل» قبله كما يُقرأ في المصحف */
const shown = (w: Word, s: Seg): string => { const p = w.segs[w.segs.indexOf(s) - 1]; return p?.pos === 'DET' ? p.t + s.t : s.t }
export const Irab = ({ word, at }: { word: Word; at: string }) => <div className="grid divide-y divide-border">{irabWord(word, at).filter(x => x.seg.pos !== 'DET').map((x, i) => <div key={i} className="seg grid grid-cols-[minmax(4.4rem,auto)_minmax(0,1fr)] items-start gap-x-4 py-3.5">
  <span className="quran-face text-[1.75rem] leading-[1.7]">{shown(word, x.seg)}</span><div className="grid gap-1.5 pt-1.5 text-[1.08rem] leading-relaxed">{x.lines.map((l, j) => <p key={j} className={`line ${l.kind}`}>{l.text}</p>)}</div></div>)}</div>
const Source = () => <p className="source mt-5 text-[.95rem] text-muted-foreground">مصدر الإعراب: {SOURCE}، والصياغة العربية من التطبيق</p>

export async function openWord(s: number, v: number, w: number): Promise<void> {
  const sura = await qc.fetchQuery(suraQuery(s)), words = sura[v - 1], word = words?.[w - 1]
  if (!word) return
  const main = word.segs.filter(x => x.pos !== 'DET'), les = [...new Map(main.flatMap(lessonsFor).map(l => [l.id, l])).values()]
  const step = (d: number): void => {
    let nv = v, nw = w + d
    if (nw < 1) { nv--; if (nv < 1) return; nw = sura[nv - 1].length } else if (nw > words.length) { nv++; nw = 1; if (nv > sura.length) return }
    void openWord(s, nv, nw)
  }
  showSheet(`${verseName(s, v)}، الكلمة ${ar(w)}`, <>
    <div className="flex items-center justify-between gap-2">
      <Button look="soft" size="icon" icon={ChevronRight} aria-label="الكلمة السابقة" onClick={() => step(-1)} />
      <p className={`quran-face word-big w t-${tint(word)}`}>{word.text}</p>
      <Button look="soft" size="icon" icon={ChevronLeft} aria-label="الكلمة التالية" onClick={() => step(1)} />
    </div>
    <div className="my-4 grid grid-cols-2 gap-2.5"><Listen look="main" className="col-span-2" icon={AudioLines} label="اسمع الكلمة وإعرابها" id={`iw${s}:${v}:${w}`} act={() => listenIrab(sura, s, v, w)} /><Listen label="اسمع الكلمة" id={`w${s}:${v}:${w}`} act={() => playWord(s, v, w)} /><Listen label="اسمع الآية" id={`v${s}:${v}`} act={() => playVerse(s, v)} /></div>
    <Irab word={word} at={`${s}:${v}:${w}`} />
    {main.map((g, i) => { const m = morph(g); return m && <p key={i} className="morph text-[.98rem] text-muted-foreground">{main.length > 1 ? `${g.t} (${POS_AR[g.pos] ?? 'كلمة'}): ${m}` : m}</p> })}
    {les.length > 0 && <><h3 className="mt-5 mb-2.5 font-semibold">اشرح لي</h3><div className="flex flex-wrap gap-2">{les.map(l => <Button key={l.id} size="sm" className="chip" onClick={() => go(`l-${l.id}`)}>{l.title}</Button>)}</div></>}
    <Group className="mt-5 bg-secondary/60!"><Row icon={BookOpenText} title="إعراب الآية كاملة" onClick={() => void openVerse(s, v)} /><Row icon={SquarePen} title="اكتب ملاحظة" onClick={() => noteFor(`${s}:${v}`, `«${word.text}»: `)} /></Group>
    <Source /></>)
}
export async function openVerse(s: number, v: number): Promise<void> {
  const sura = await qc.fetchQuery(suraQuery(s)), words = sura[v - 1]; if (!words) return
  showSheet(`إعراب ${verseName(s, v)}`, <>
    <Verse words={words} s={s} v={v} />
    <div className="my-4 grid grid-cols-2 gap-2.5"><Listen look="main" className="col-span-2" icon={AudioLines} label="اسمع إعراب الآية" id={`iv${s}:${v}`} act={() => listenIrab(sura, s, v)} /><Listen label="كلمة كلمة" id={`ww${s}:${v}`} act={() => playWords(s, v, words.length)} /><Listen label="اسمع الآية" id={`v${s}:${v}`} act={() => playVerse(s, v)} /></div>
    {words.map((w, i) => <section key={i} className="vw -mx-3 rounded-3xl px-3 pt-3" data-ref={`${s}:${v}:${i + 1}`}><div className="flex items-center justify-between"><h3 className="quran-face text-[2rem] leading-[1.9]">{w.text}</h3><Listen iconOnly look="soft" size="icon" label="اسمع" id={`w${s}:${v}:${i + 1}`} act={() => playWord(s, v, i + 1)} /></div><Irab word={w} at={`${s}:${v}:${i + 1}`} /></section>)}
    <Source /></>)
}
export function noteFor(ref: string, start = ''): void {
  const [s, v] = ref.split(':').map(Number)
  ask(ref ? `ملاحظة على ${verseName(s, v)}` : 'ملاحظة جديدة', start, text => void write('notes', { id: uid(), ref, text, at: Date.now() }).then(() => toast('حُفظت الملاحظة')), 'اكتب ما تريد تذكره')
}
async function toggleMark(id: string, on: boolean): Promise<void> {
  if (on) await erase('marks', id); else await write('marks', { id, at: Date.now() })
  toast(on ? 'أُزيلت العلامة' : 'وُضعت علامة على الآية')
}

/* ---------- قائمة السور والبحث ---------- */
export function SuraList() {
  const [q, type] = useState(''), [slow, settle] = useState(''), k = plain(q), rw = useRiwaya(), pack = useRiwayaPack(rw.id).data, [last] = useSetting(own('last', rw.id), ''), [ls, lv] = last.split(':').map(Number)
  useEffect(() => { const t = setTimeout(() => settle(plain(q)), 350); return () => clearTimeout(t) }, [q])
  const spot = findRef(q)
  const hits = useQuery({ queryKey: ['search', slow], queryFn: () => search(slow), enabled: slow.length > 2 && slow === k })
  const list = SURAS.map((n, i) => ({ n, i })).filter(({ n, i }) => !k || plain(n).includes(k) || String(i + 1) === q.trim())
  return <Page title="الفهرس والبحث" up="mushaf">
    <SearchBox value={q} onChange={type} label="كلمات من آية، أو سورة ورقم آية" />
    {rw.id !== 'hafs' && <p className="mt-2.5 px-1 text-muted-foreground">تبحث بنص حفص وأرقام آياته، وتفتح النتيجة في مكانها من رواية {rw.short}.</p>}
    {spot && <Group className="spot mt-4"><Row icon={BookOpenText} title={spot.label} sub="افتحها في المصحف" href={`#${spot.to}`} /></Group>}
    {!k && SURAS[ls - 1] && <a href="#mushaf" className="resume night press mt-4 flex items-center gap-4 rounded-3xl px-5 py-4"><BookOpenText className="size-7 text-gold" aria-hidden /><span className="flex-1"><span className="block text-muted-foreground">تابع القراءة</span><span className="block text-[1.2rem] font-semibold">{verseName(ls, lv)}</span></span><ChevronLeft className="size-6" aria-hidden /></a>}
    {k.length > 2 && <div className="hits mt-5" aria-live="polite">{hits.data && slow === k ? <><h2 className="mb-3 text-[1.2rem] font-semibold">{hits.data.rows.length ? `${hits.data.more ? 'أول ' : ''}${verses(hits.data.rows.length)} فيها هذا النص` : 'لا توجد آية فيها هذا النص'}</h2><Group>{hits.data.rows.map(r => <a key={`${r.s}:${r.v}`} className="hit row block px-4 py-3" href={`#a-${r.s}-${r.v}`}><span className="quran-face block text-[1.55rem] leading-[2.1]">{r.text}</span><span className="text-muted-foreground">{verseName(r.s, r.v)}</span></a>)}</Group></> : <p className="text-muted-foreground">يبحث في الآيات…</p>}</div>}
    {list.length > 0 && <Group className="mt-5"><ol className="suras">{list.map(({ n, i }) => <li key={i}><Row href={`#a-${i + 1}-1`} lead={<Medal n={i + 1} />} title={<span className="text-[1.12rem]">{n}</span>} value={verses(pack ? countIn(pack, i + 1) : COUNTS[i])} /></li>)}</ol></Group>}
  </Page>
}
/** رقم داخل نجمة ثمانية كعلامة الآية في المصاحف */
export const Medal = ({ n, done }: { n: number; done?: boolean }) => <span className={cn('medal', done && 'done')}>{ar(n)}</span>

/* ---------- قارئ السورة ---------- */
const VerseCard = memo(function VerseCard({ words, s, v, marked, notes }: { words: Word[]; s: number; v: number; marked: boolean; notes: number }) {
  return <section className="verse" id={`v${v}`}><Verse words={words} s={s} v={v} />
    <div className="mt-1 flex items-center gap-0.5"><span className="me-auto" aria-label={`آية ${v}`}><Medal n={v} /></span>
      <Listen iconOnly look="plain" size="icon" label="اسمع" icon={Play} id={`s${s}:${v}`} act={() => playFrom(s, v)} />
      <Button look="plain" size="icon" icon={Bookmark} aria-label="علامة" aria-pressed={marked} className={marked ? 'text-gold! *:fill-current' : ''} onClick={() => void toggleMark(`${s}:${v}`, marked)} />
      <Button look="plain" size="icon" icon={StickyNote} aria-label={notes ? `ملاحظات (${ar(notes)})` : 'ملاحظة'} className={notes ? 'text-gold!' : ''} onClick={() => noteFor(`${s}:${v}`)} />
      <Button size="sm" className="ms-1" onClick={() => void openVerse(s, v)}>إعراب الآية</Button></div><TafsirFold s={s} v={v} /></section>
})
function SaveSura({ s }: { s: number }) {
  const { reciter } = useStore(player), [step, tick] = useState(''), off = useRef(false), saved = useQuery({ queryKey: ['saved', reciter.id, s], queryFn: () => isSaved(reciter, s) }).data
  if (!canSave()) return null
  const run = (): void => {
    if (step) { off.current = true; return }
    off.current = false; tick('يبدأ الحفظ')
    saveSura(reciter, s, (d, n) => tick(`يحفظ ${ar(d)} من ${ar(n)}، اضغط للإيقاف`), () => off.current)
      .then(() => toast(off.current ? 'توقف الحفظ. اضغط مرة ثانية ليكمل من مكانه.' : 'حُفظ الصوت، وتسمعه الآن بلا إنترنت'), () => toast('لم يكتمل الحفظ. تأكد من الإنترنت والمساحة، ثم اضغط ليكمل من مكانه.'))
      .finally(() => { tick(''); void qc.invalidateQueries({ queryKey: ['saved'] }) })
  }
  return saved && !step ? <Row icon={CircleCheck} title="صوت السورة محفوظ" sub={`تسمعه بلا إنترنت بصوت ${reciter.name}`} /> : <Row icon={Download} label={step ? undefined : 'احفظ صوت السورة'} title={step || 'احفظ صوت السورة'} sub={step ? undefined : 'لتسمعها بلا إنترنت'} end={<span />} onClick={run} />
}
function JumpGrid({ s, at }: { s: number; at: number }) {
  return <div className="grid grid-cols-[repeat(auto-fill,minmax(3.4rem,1fr))] gap-2">{Array.from({ length: COUNTS[s - 1] }, (_, i) => <button key={i} type="button" ref={i + 1 === at ? el => { el?.scrollIntoView({ block: 'center' }) } : undefined} aria-label={`آية ${i + 1}`} onClick={() => go(`s-${s}-${i + 1}`)} className={cn('press min-h-13 rounded-2xl text-[1.1rem]', i + 1 === at ? 'bg-primary font-semibold text-primary-foreground' : 'bg-secondary')}>{ar(i + 1)}</button>)}</div>
}
/** سماع السورة مع إعرابها من الآية التي وصل إليها القارئ */
function IrabRow({ sura, s, v }: { sura?: Sura; s: number; v: number }) {
  const on = useStore(player).key === `is${s}`
  return <Row icon={AudioLines} title={on ? 'أوقف سماع الإعراب' : 'اسمع السورة مع إعرابها'} sub={on ? undefined : `من الآية ${ar(v)}: التلاوة، ثم إعراب كل كلمة بصوت الجهاز`} onClick={() => { if (on) stop(); else if (sura) listenIrab(sura, s, v, 0, true) }} />
}
export function Reader({ s, at }: { s: number; at: number }) {
  const { data: sura, error } = useSura(s), marks = useTable('marks'), notes = useTable('notes'), [colour, paint] = useSetting('colour', true), { reciter } = useStore(player)
  const [whole, fill] = useState(false), [now, setNow] = useState(at || 1), box = useRef<HTMLDivElement>(null)
  const marked = new Set(marks.map(m => m.id)), noted = new Map<string, number>()
  for (const n of notes) noted.set(n.ref, (noted.get(n.ref) ?? 0) + 1)
  useEffect(() => { if (sura) startTransition(() => fill(true)) }, [sura])
  useLayoutEffect(() => { const x = sura && at ? document.getElementById(`v${at}`) : null; if (!x) return
    // الآيات البعيدة ارتفاعها تقديري حتى تُرسم، فنعيد الضبط بضع لقطات ما لم يلمس المستخدم الشاشة
    let n = 12, id = 0; const go = (): void => { x.scrollIntoView(); if (n-- > 0) id = requestAnimationFrame(go) }, end = (): void => { n = 0 }
    x.classList.add('flash'); setNow(at); go(); addEventListener('touchstart', end, { once: true, passive: true }); addEventListener('wheel', end, { once: true, passive: true })
    return () => { cancelAnimationFrame(id); removeEventListener('touchstart', end); removeEventListener('wheel', end) }
  }, [sura, at])
  useEffect(() => {
    if (!whole || !box.current) return
    if (!('IntersectionObserver' in window)) { setSetting('last', `${s}:${at || 1}`); return }
    let t = 0
    const o = new IntersectionObserver(es => { const e = es.find(x => x.isIntersecting); if (!e) return; const v = +e.target.id.slice(1); clearTimeout(t); t = window.setTimeout(() => { setNow(v); setSetting('last', `${s}:${v}`) }, 500) }, { rootMargin: '-20% 0px -70% 0px' })
    box.current.querySelectorAll('.verse').forEach(x => o.observe(x))
    return () => { o.disconnect(); clearTimeout(t) }
  }, [whole, s, at])
  if (error) throw error
  return <Page title={`سورة ${SURAS[s - 1]}`} up="mushaf" hero ready={!!sura} actions={<>
    <Button look="glass" size="sm" className="h-12" aria-label="اذهب إلى آية" onClick={() => showSheet('اذهب إلى آية', <JumpGrid s={s} at={now} />)}>آية {ar(now)}<ChevronDown className="size-4.5" aria-hidden /></Button></>}>
    <header className="night lines relative -mt-16 overflow-hidden rounded-[2rem] px-5 pt-20 pb-6 text-center">
      <h1 className="text-[2.3rem] leading-tight font-semibold">سورة {SURAS[s - 1]}</h1><p className="mt-1 text-muted-foreground">{verses(COUNTS[s - 1])}، اضغط أي كلمة لترى إعرابها</p>
      {s !== 1 && s !== 9 && <p className="quran-face mt-3 text-[1.9rem] leading-[2]">{BASMALA}</p>}
      <div className="mt-4 flex flex-wrap justify-center gap-2.5"><Listen look="main" label="اسمع السورة" icon={Play} id={`s${s}:1`} act={() => playFrom(s, 1)} /><Button look="glass" icon={Mic} aria-label="القارئ" onClick={pickReciter}><span className="max-w-[11rem] truncate">{reciter.name.split('،')[0]}</span></Button></div>
    </header>
    <Group className="mt-4"><Row icon={BookOpenText} title="صفحة المصحف" sub={`من الآية ${ar(now)}`} href={`#a-${s}-${now}`} /><IrabRow sura={sura} s={s} v={now} /><Row icon={Palette} title="لوّن حالات الإعراب" end={<Switch label="لوّن حالات الإعراب" checked={colour} onChange={paint} />} /><SaveSura s={s} /></Group>
    {colour && <Legend className="mt-5 px-2" />}
    <div ref={box} className={cn('reader mt-4 rounded-[2rem] bg-card px-4', !colour && 'plainink')} data-s={s}>{sura?.slice(0, whole ? undefined : Math.max(at + 8, 16)).map((w, i) => <VerseCard key={i} words={w} s={s} v={i + 1} marked={marked.has(`${s}:${i + 1}`)} notes={noted.get(`${s}:${i + 1}`) ?? 0} />)}</div>
    <Heading className="sr-only">التنقل بين السور</Heading>
    <Group className="mt-5">{s < 114 && <Row icon={ListOrdered} title={`التالية: ${SURAS[s]}`} href={`#s-${s + 1}`} />}{s > 1 && <Row icon={ListOrdered} title={`السابقة: ${SURAS[s - 2]}`} href={`#s-${s - 1}`} />}</Group>
  </Page>
}
