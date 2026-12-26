import { ArrowRight, BookMarked, BookOpenText, Bookmark, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Download, ListOrdered, Mic, Pencil, Play, ScrollText, Search, StickyNote, Trash2, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { player, playGuest, playOn, stop } from './audio.ts'
import { ask, Button, Group, LinkButton, Options, Page, pick, pickReciter, Row, Skeleton, useStore } from './components.tsx'
import { ar, digits, SURAS } from './data.ts'
import type { Mark } from './db.ts'
import { noteFor, openVerse, verseName } from './mushaf.tsx'
import { canKeep, countIn, firstOn, fontsFor, glyphFont, holds, JUZ, juzOf, keepAll, keptFonts, LAST, loadGlyph, loadText, pageOf, ready, surasOn, TEXT_FONT, textQuery, useGlyphs, type Leaf, type Line, type Pack } from './pages.ts'
import { erase, qc, setSetting, useSetting, useTable, write } from './query.ts'
import { canRiwaya, familyOf, markId, markOf, MISSING, own, RIWAYAT, riwayaOf, useRiwaya, useRiwayaPack, type Riwaya } from './riwaya.ts'
import { Tafsir } from './tafsir.tsx'
import { closeSheet, cn, go, route, sheet, showSheet, toast } from './ui.ts'

type Ref = [number, number]
const same = (a: Ref | null, s: number, v: number): boolean => a?.[0] === s && a[1] === v
/** الخط جاهز، أو ننتظره، أو تأخر فنعرض نص الصفحة بخط واحد خفيف محفوظ مع التطبيق */
function useFace(leaf: Leaf, r: string): 'wait' | 'glyph' | 'text' {
  const other = r !== 'hafs', need = other ? [] : fontsFor(leaf), key = need.join(), on = (): boolean => need.every(f => ready.has(glyphFont(f)))
  const [face, set] = useState<'wait' | 'glyph' | 'text'>(other ? 'text' : on() ? 'glyph' : 'wait')
  useEffect(() => {
    if (other) return // خط الرواية يُحمّل مع نصها قبل فتح الصفحات
    if (on()) { set('glyph'); return }
    let alive = true
    const text = (): void => { void loadText().catch(() => undefined).then(() => { if (alive) set(f => (f === 'glyph' ? f : 'text')) }) }, t = setTimeout(text, 1500)
    Promise.all(need.map(loadGlyph)).then(() => { if (alive) { clearTimeout(t); set('glyph') } }, () => { clearTimeout(t); text() })
    return () => { alive = false; clearTimeout(t) }
  }, [key])
  return face
}
const LineView = memo(function LineView({ line, face, r, f, sel, now, marked }: { line: Line; face: 'glyph' | 'text'; r: string; f: number; sel: Ref | null; now: Ref | null; marked: Set<string> }) {
  const font = (n: number): React.CSSProperties => ({ fontFamily: face === 'glyph' ? `'${glyphFont(n)}'` : r === 'hafs' ? `'${TEXT_FONT}', 'Amiri Quran', serif` : `'${familyOf(r)}'` })
  if (line[0] === 'h') return <div className="ml head"><span style={font(0)}>{line[2]}</span></div>
  if (line[0] === 'b') return <div className="ml mid"><span style={font(1)}>{line[1]}</span></div>
  return <div className="ml"><span className={cn('fit', face === 'glyph' && 'glyphs')} style={font(f)}>{line[1].map(([s, v, t], i) => <span key={`${s}:${v}`} role="button" tabIndex={0} aria-label={verseName(s, v)} data-s={s} data-v={v} className={cn('run', marked.has(`${s}:${v}`) && 'marked', same(now, s, v) && 'now', same(sel, s, v) && 'sel')}>{t}{face === 'text' && i < line[1].length - 1 ? ' ' : ''}</span>)}</span></div>
})
const LeafView = memo(function LeafView({ p, r, glyphs, sel, now, marked }: { p: number; r: string; glyphs: Pack; sel: Ref | null; now: Ref | null; marked: Set<string> }) {
  const leaf = glyphs.pages[p - 1], face = useFace(leaf, r), other = r !== 'hafs', text = useQuery({ ...textQuery, enabled: !other && face === 'text' }).data, box = useRef<HTMLDivElement>(null)
  const lines = other || face === 'glyph' ? leaf.l : face === 'text' ? text?.pages[p - 1].l : undefined, suras = surasOn(glyphs, p)
  // عرض السطر في المطبوع ثابت. نملأ عرض الشاشة به، ونقرّب كل سطر إلى الهامش كما في الورق
  useLayoutEffect(() => {
    const el = box.current; if (!el || !lines) return
    const fit = (): void => {
      const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return
      const em = Math.min(w / (p < 3 ? 14.2 : 16.5), h / (Math.max(lines.length, 15) * 1.5) * (matchMedia('(min-width: 64rem)').matches ? 1 : 1.25)); el.style.fontSize = `${em}px`
      const row = el.querySelector('.ml:has(.fit)')?.clientHeight; if (row) el.style.setProperty('--row', `${row}px`) // التظليل بارتفاع السطر تمامًا
      if (p < 3) return
      const full = em * 16.1
      el.querySelectorAll<HTMLElement>('.fit').forEach(x => { x.style.transform = ''; x.style.wordSpacing = ''; const n = x.offsetWidth, gaps = (x.textContent ?? '').trim().split(/[ \u00a0]/).length - 1
        if (face === 'text' && n < full && n > full * .7 && gaps > 0) x.style.wordSpacing = `${(full - n) / gaps}px`
        else if (n > full * .93) x.style.transform = `scaleX(${full / n})` })
    }
    fit(); if (!('ResizeObserver' in window)) return
    const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect()
  }, [lines, face, p])
  return <article className="leaf" aria-label={`الصفحة ${ar(p)}`}>
    <header className="leaf-top"><span>{suras.map(s => SURAS[s - 1]).join('، ')}</span>{other && <span className="font-semibold text-gold">رواية {riwayaOf(r).short}</span>}<span>الجزء {ar(juzOf(p))}</span></header>
    <div ref={box} className={cn('leaf-lines', p < 3 && 'opening')} lang="ar">{lines ? lines.map((l, i) => <LineView key={i} line={l} face={face as 'glyph' | 'text'} r={r} f={leaf.f ?? 0} sel={sel} now={now} marked={marked} />) : leaf.l.map((_, i) => <div key={i} className="ml"><span className="ghost" /></div>)}</div>
  </article>
})

/* ---------- العلامات ---------- */
export function setMark(s: number, v: number, name = '', r = 'hafs'): void { void write('marks', { id: markId(r, s, v), at: Date.now(), ...(name && { name }) }).then(() => toast(name ? `وُضعت علامة «${name}»` : 'وُضعت العلامة')) }
export const nameMark = (m: Mark): void => ask('اسم العلامة', m.name ?? '', t => void write('marks', { ...m, name: t.trim().slice(0, 60) }), 'مثل: وردي اليومي، أو حفظي')
function MarkList({ pack, p, r, open }: { pack: Pack; p: number; r: string; open: (s: number, v: number) => void }) {
  const marks = [...useTable('marks')].sort((a, b) => b.at - a.at), [s, v] = firstOn(pack, p), here = marks.some(m => m.id === markId(r, s, v))
  return <><Button look="main" size="wide" icon={Bookmark} disabled={here} onClick={() => setMark(s, v, '', r)}>{here ? 'على هذه الصفحة علامة' : `ضع علامة على الصفحة ${ar(p)}`}</Button>
    {marks.length ? <Group className="mt-4 bg-secondary/60!"><ul>{marks.map(m => { const { s: ms, v: mv, r: mr } = markOf(m.id); return <li key={m.id} className="flex items-center"><button type="button" className="row min-h-16 min-w-0 flex-1 px-4 py-2.5 text-start" onClick={() => { if (mr === r) open(ms, mv); else { closeSheet(); go(`r-${mr}-${ms}-${mv}`) } }}><span className="block truncate font-semibold">{m.name || verseName(ms, mv)}</span><span className="block text-[.95rem] text-muted-foreground">{m.name && `${verseName(ms, mv)}، `}{mr === r ? `الصفحة ${ar(pageOf(pack, ms, mv))}` : `رواية ${riwayaOf(mr).short}`}</span></button>
      <Button look="plain" size="icon" icon={Pencil} aria-label={`سمّ علامة ${verseName(ms, mv)}`} onClick={() => nameMark(m)} /><Button look="plain" size="icon" icon={Trash2} aria-label={`احذف علامة ${verseName(ms, mv)}`} onClick={() => void erase('marks', m.id).then(() => toast('حُذفت العلامة', { label: 'تراجع', run: () => { toast('رجعت العلامة'); void write('marks', m) } }))} /></li> })}</ul></Group>
      : <p className="mt-4 px-1 text-muted-foreground">لا علامات بعد. ضع ما تشاء منها، وسمّ كل واحدة: وردك، أو حفظك، أو أين وقفت.</p>}</>
}

/* ---------- خيارات المصحف ---------- */
function KeepMushaf() {
  const kept = useQuery({ queryKey: ['kept'], queryFn: keptFonts }).data ?? 0, [step, tick] = useState(''), off = useRef(false)
  if (!canKeep()) return null
  if (kept === 48 && !step) return <Row icon={CircleCheck} title="صفحات المصحف محفوظة" sub="تفتح كلها بلا إنترنت" />
  const run = (): void => {
    if (step) { off.current = true; return }
    off.current = false; tick('يبدأ الحفظ')
    keepAll(n => tick(`يحفظ ${ar(n)} من ${ar(48)}، اضغط للإيقاف`), () => off.current).then(() => toast(off.current ? 'توقف الحفظ. اضغط مرة ثانية ليكمل من مكانه.' : 'حُفظ المصحف كاملًا'), () => toast('لم يكتمل الحفظ. تأكد من الإنترنت والمساحة، ثم اضغط ليكمل من مكانه.')).finally(() => { tick(''); void qc.invalidateQueries({ queryKey: ['kept'] }) })
  }
  return <Row icon={Download} label={step ? undefined : 'احفظ صفحات المصحف كاملة'} title={step || 'احفظ صفحات المصحف كاملة'} sub={step ? undefined : 'نحو ٣٥ ميغابايت، لتفتح بخط المصحف بلا إنترنت'} end={<span />} onClick={run} />
}
/* ---------- الروايات ---------- */
/** الآية التي نبقى عليها حين تتبدل الرواية، برقمها في حفص */
let carry: Ref | null = null
const toHafs = (pack: Pack, [s, v]: Ref): Ref => [s, pack.to?.[s - 1][v - 1] ?? v]
const fromHafs = (pack: Pack, [s, v]: Ref): Ref => [s, pack.from?.[s - 1][v - 1] ?? v]
function swap(r: string, at: Ref): void { stop(); carry = at; setSetting('riwaya', r) }
const pickRiwaya = (now: string, at: Ref): void => showSheet('الرواية', <><Options value={now} options={RIWAYAT.map(x => ({ value: x.id, label: x.name }))} onChange={r => { if (r !== now) swap(r, at) }} />
  <p className="mt-4 px-1 text-[.95rem] text-muted-foreground">لكل رواية نصها وخطها وصفحاتها من مجمع الملك فهد، وتلاوتها بها. تُحمّل أول مرة (نحو نصف ميغابايت) ثم تفتح بلا إنترنت، أما التلاوة فتحتاج إلى إنترنت.</p>
  <p className="mt-2.5 px-1 text-[.95rem] text-muted-foreground">بقي من القراءات السبع {MISSING}: لم نجد لها نصًا منشورًا من جهة معروفة، فتركناها.</p></>)
const useVoice = (rw: Riwaya) => { const [id, set] = useSetting(own('voice', rw.id), ''); return [rw.voices.find(v => v.id === id) ?? rw.voices[0], set] as const }
function Menu({ pack, p, rw }: { pack: Pack; p: number; rw: Riwaya }) {
  const { reciter } = useStore(player), [s, v] = firstOn(pack, p), [voice, setVoice] = useVoice(rw), choose = <Row icon={BookOpenText} title="الرواية" value={rw.name} onClick={() => pickRiwaya(rw.id, toHafs(pack, [s, v]))} />
  if (rw.id !== 'hafs') return <><Group className="bg-secondary/60!">{choose}<Row icon={ListOrdered} title="فهرس السور" onClick={() => go('index')} /><Row icon={Mic} title="القارئ" value={voice.name} onClick={rw.voices.length > 1 ? () => pick('القارئ', voice.id, rw.voices.map(x => ({ value: x.id, label: x.name })), x => { stop(); setVoice(x) }) : undefined} /></Group>
    <p className="mt-4 px-1 text-[.95rem] text-muted-foreground">رواية {rw.name}، بنص مجمع الملك فهد وخطه وترقيم آياته. صفحاتها محفوظة على جهازك.</p>
    <p className="mt-2.5 px-1 text-[.95rem] text-muted-foreground">الإعراب والتفسير وصوت الكلمة الواحدة في التطبيق لرواية حفص وحدها.{!voice.read && ' وتلاوة هذه الرواية بلا توقيت للآيات، فتُسمع السورة من أولها.'}</p></>
  return <><Group className="bg-secondary/60!">{canRiwaya() && choose}<Row icon={ListOrdered} title="فهرس السور" onClick={() => go('index')} /><Row icon={BookOpenText} title="الإعراب كلمة كلمة" sub={`من ${verseName(s, v)}`} onClick={() => go(`s-${s}-${v}`)} /><Row icon={Mic} title="القارئ" value={reciter.name} onClick={pickReciter} /><KeepMushaf /></Group>
    <p className="mt-4 px-1 text-[.95rem] text-muted-foreground">مصحف المدينة، رواية حفص عن عاصم. الصفحات والأسطر كما في المطبوع.</p></>
}

function Jump({ p, to }: { p: number; to: (n: number) => void }) {
  const [t, type] = useState(''), n = digits(t)
  return <form onSubmit={e => { e.preventDefault(); if (n >= 1 && n <= LAST) to(n); else toast('اكتب رقمًا من ١ إلى ٦٠٤') }}>
    <div className="flex gap-2.5"><input value={t} onChange={e => type(e.target.value)} inputMode="numeric" autoComplete="off" aria-label="رقم الصفحة" placeholder={`من ١ إلى ${ar(LAST)}`} className="min-h-13 min-w-0 flex-1 rounded-2xl bg-secondary px-4 text-[1.1rem] outline-none focus:ring-2 focus:ring-ring" /><Button look="main" type="submit">افتح</Button></div>
    <h3 className="mt-6 mb-2.5 font-semibold">الأجزاء</h3><div className="grid grid-cols-[repeat(auto-fill,minmax(3.4rem,1fr))] gap-2">{JUZ.map((x, i) => <button key={x} type="button" aria-label={`الجزء ${ar(i + 1)}`} onClick={() => to(x)} className={cn('press min-h-13 rounded-2xl text-[1.1rem]', juzOf(p) === i + 1 ? 'bg-primary font-semibold text-primary-foreground' : 'bg-secondary')}>{ar(i + 1)}</button>)}</div></form>
}

/* ---------- ما يُفعل بآية ---------- */
const Act = ({ icon: Icon, label, run, lit = false }: { icon: typeof Play; label: string; run: () => void; lit?: boolean }) => <button type="button" className={cn('press grid flex-1 place-items-center gap-1 rounded-2xl py-2 text-[.88rem]', lit && 'text-gold')} aria-pressed={lit} onClick={run}><Icon className={cn('size-6', lit && Icon === Bookmark && 'fill-current')} aria-hidden />{label}</button>
function Panel({ at: [s, v], top, close, tafsir, setTafsir }: { at: Ref; top: boolean; close: () => void; tafsir: boolean; setTafsir: (v: boolean) => void }) {
  const marks = useTable('marks'), notes = useTable('notes'), mark = marks.find(m => m.id === `${s}:${v}`), noted = notes.some(n => n.ref === `${s}:${v}`), on = useStore(player).key === `p${s}:${v}`
  const act = (icon: typeof Play, label: string, run: () => void, lit = false): React.ReactNode => <Act {...{ icon, label, run, lit }} />
  return <section className={cn('ayah-panel glass-thick', top && 'up')} aria-label={`آية ${verseName(s, v)}`}>
    <div className="flex items-center ps-2"><b className="flex-1 text-[1.1rem]">{verseName(s, v)}</b><Button look="plain" size="icon" icon={X} aria-label="أغلق خيارات الآية" onClick={close} /></div>
    <div className="flex">{act(Play, on ? 'أوقف' : 'اقرأ من هنا', () => { if (on) stop(); else { playOn(s, v); if (!tafsir) close() } }, on)}{act(ScrollText, 'التفسير', () => setTafsir(!tafsir), tafsir)}{act(BookOpenText, 'الإعراب', () => void openVerse(s, v))}{act(Bookmark, 'علامة', () => { if (mark) void erase('marks', mark.id).then(() => toast('أُزيلت العلامة')); else setMark(s, v) }, !!mark)}{act(StickyNote, 'ملاحظة', () => noteFor(`${s}:${v}`), noted)}</div>
    {tafsir && <div className="panel-tafsir"><Tafsir key={`${s}:${v}`} s={s} v={v} /></div>}
  </section>
}

/** آية في رواية غير حفص: لا نعرض هنا إعرابًا ولا تفسيرًا، بل نفتح الآية المقابلة في حفص */
function GuestPanel({ at: [s, v], pack, rw, top, close }: { at: Ref; pack: Pack; rw: Riwaya; top: boolean; close: () => void }) {
  const id = markId(rw.id, s, v), mark = useTable('marks').find(m => m.id === id), on = useStore(player).key === `p${id}`, [voice] = useVoice(rw), h = toHafs(pack, [s, v])
  return <section className={cn('ayah-panel glass-thick', top && 'up')} aria-label={`آية ${verseName(s, v)}`}>
    <div className="flex items-center ps-2"><b className="flex-1 text-[1.1rem]">{verseName(s, v)}</b><Button look="plain" size="icon" icon={X} aria-label="أغلق خيارات الآية" onClick={close} /></div>
    <div className="flex"><Act icon={Play} label={on ? 'أوقف' : voice.read ? 'اقرأ من هنا' : 'اسمع السورة'} lit={on} run={() => { if (on) stop(); else { playGuest({ ...voice, r: rw.id }, s, v, n => countIn(pack, n)); close() } }} /><Act icon={Bookmark} label="علامة" lit={!!mark} run={() => { if (mark) void erase('marks', id).then(() => toast('أُزيلت العلامة')); else setMark(s, v, '', rw.id) }} /><Act icon={BookOpenText} label="افتحها في حفص" run={() => swap('hafs', h)} /></div>
    <p className="px-3 pt-1 pb-2 text-[.92rem] text-muted-foreground">الإعراب والتفسير لرواية حفص وحدها. هذه الآية فيها {h[1] === v ? 'بالرقم نفسه' : `رقم ${ar(h[1])}`}.</p>
  </section>
}

/** حين يرجع المستخدم إلى صفحة فتحها ثم قلّب، نفتح آخر ما وصل إليه لا أول ما فتحه */
let left = { hash: '', p: 0 }
/** ayah برقمها في حفص، كما تعطيها كل روابط التطبيق. spot آية برقمها في روايتها، كما تحفظها العلامة */
export function Mushaf({ page, ayah, spot }: { page?: number; ayah?: Ref; spot?: { r: string; s: number; v: number } }) {
  const chosen = useRiwaya(), rw = canRiwaya() ? chosen : RIWAYAT[0], hafs = rw.id === 'hafs', glyphs = useGlyphs(), other = useRiwayaPack(rw.id), [turned, turn] = useState(!spot || !canRiwaya())
  const { data: pack, error } = hafs ? glyphs : other, [last] = useSetting(own('last', rw.id), ''), [saved] = useSetting(own('page', rw.id), 0)
  useEffect(() => { if (!turned) { if (rw.id !== spot!.r) { stop(); setSetting('riwaya', spot!.r) } turn(true) } }, [])
  if (error && hafs) throw error
  if (error) return <Page title={`رواية ${rw.short}`}><p>لم تصل صفحات هذه الرواية. اتصل بالإنترنت ثم حاول من جديد، وبعد أول تحميل تفتح بلا إنترنت.</p><div className="mt-5 flex flex-wrap gap-2.5"><Button look="main" onClick={() => void other.refetch()}>حاول من جديد</Button><Button onClick={() => setSetting('riwaya', 'hafs')}>افتح مصحف حفص</Button></div></Page>
  if (!pack || !turned) return <div className="px-4 pt-20"><Skeleton /></div>
  const [ls, lv] = last.split(':').map(Number), hash = route.get().hash, back = !carry && route.get().move === 'pop' && left.hash === hash ? left.p : 0
  const resume = SURAS[ls - 1] ? (saved && holds(pack, saved, ls, lv) ? saved : pageOf(pack, ls, lv)) : 1
  const at: Ref | undefined = carry ? fromHafs(pack, carry) : back ? undefined : spot?.r === rw.id ? [spot.s, Math.min(spot.v, countIn(pack, spot.s))] : ayah && fromHafs(pack, ayah)
  return <Book key={rw.id} rw={rw} pack={pack} start={back || (at ? pageOf(pack, ...at) : page ?? resume)} ayah={at} />
}
function Book({ rw, pack, start, ayah }: { rw: Riwaya; pack: Pack; start: number; ayah?: Ref }) {
  const [p, turn] = useState(start), [sel, select] = useState<Ref | null>(ayah ?? null), [panel, show] = useState(false), [top, up] = useState(false), [tafsir, setTafsir] = useState(false), box = useRef<HTMLDivElement>(null), cur = useRef(start)
  const marks = useTable('marks'), marked = useMarked(marks, rw.id), play = useStore(player), t = play.track, mine = play.guest === (rw.id === 'hafs' ? '' : rw.id), now: Ref | null = t && mine && !t.basmala && !t.w && !t.whole ? [t.s, t.v] : null
  const to = useCallback((n: number, smooth = false): void => {
    const x = Math.min(Math.max(n, 1), LAST), el = box.current, glide = smooth && Math.abs(x - cur.current) <= 1
    if (!glide || !el?.clientWidth) { cur.current = x; turn(x) } // عند الانزلاق يتغير الرقم مع حركة الصفحة نفسها
    el?.scrollTo?.({ left: -(x - 1) * el.clientWidth, behavior: glide ? 'smooth' : 'instant' })
  }, [])
  useLayoutEffect(() => { carry = null; to(start); const el = box.current; if (!el || !('ResizeObserver' in window)) return; let w = el.clientWidth; const o = new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; to(cur.current) } }); o.observe(el); return () => o.disconnect() }, [])
  useEffect(() => {
    left = { hash: route.get().hash, p }
    const id = setTimeout(() => { const [s, v] = firstOn(pack, p); setSetting(own('last', rw.id), `${s}:${v}`); setSetting(own('page', rw.id), p) }, 400); return () => clearTimeout(id)
  }, [p, pack])
  // نقلب الصفحة مع القارئ إن كان المستخدم واقفًا على الصفحة التي تُتلى
  const heard = useRef(0), key = now ? `${now[0]}:${now[1]}` : ''
  useEffect(() => { if (!now || !play.key.startsWith('p')) { heard.current = 0; return } const n = holds(pack, cur.current, ...now) ? cur.current : pageOf(pack, ...now); if (heard.current && n !== heard.current && cur.current === heard.current) to(n, true); heard.current = n }, [key, play.key])
  useEffect(() => { const f = (e: KeyboardEvent): void => { if (sheet.get()?.open || (e.target as Element).closest?.('input, textarea')) return; if (e.key === 'ArrowLeft') to(cur.current + 1, true); else if (e.key === 'ArrowRight') to(cur.current - 1, true); else if (e.key === 'Escape') { show(false); select(null) } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [to])
  const scroll = (): void => { const el = box.current; if (!el?.clientWidth) return; const n = Math.round(Math.abs(el.scrollLeft) / el.clientWidth) + 1; if (n !== cur.current) { cur.current = n; turn(n); show(false); select(null) } }
  const press = (e: MouseEvent | React.KeyboardEvent): void => {
    const r = (e.target as Element).closest<HTMLElement>('.run'); if (!r) { show(false); select(null); return }
    const a: Ref = [+r.dataset.s!, +r.dataset.v!]; if (panel && same(sel, ...a)) { show(false); select(null); return }
    up(r.getBoundingClientRect().bottom > innerHeight * .5); select(a); show(true)
  }
  const open = (s: number, v: number): void => { closeSheet(); to(pageOf(pack, s, v)); select([s, v]) }
  const title = surasOn(pack, p).map(s => SURAS[s - 1])[0], [fs, fv] = firstOn(pack, p)
  return <div className="mushaf page"><h1 className="sr-only">المصحف</h1>
    <header className="mushaf-bar"><LinkButton look="plain" size="icon" icon={ArrowRight} aria-label="الرئيسية" href="#home" />
      <Button look="plain" size="sm" className="min-w-0 px-2! font-semibold text-foreground!" aria-label="خيارات المصحف" onClick={() => showSheet('المصحف', <Menu rw={rw} pack={pack} p={cur.current} />)}><span className="truncate">{title}</span><ChevronDown className="size-4.5 shrink-0" aria-hidden /></Button>
      {rw.id === 'hafs' ? <LinkButton size="sm" className="ms-auto" href={`#s-${sel?.[0] ?? fs}-${sel?.[1] ?? fv}`}>إعراب</LinkButton> : <Button size="sm" className="ms-auto" aria-label={`الرواية ${rw.name}، غيّرها`} onClick={() => pickRiwaya(rw.id, toHafs(pack, sel ?? firstOn(pack, cur.current)))}>{rw.short}</Button>}<LinkButton look="plain" size="icon" icon={Search} aria-label="ابحث عن آية" href="#index" /><Button look="plain" size="icon" icon={BookMarked} aria-label="العلامات" onClick={() => showSheet('العلامات', <MarkList r={rw.id} pack={pack} p={cur.current} open={open} />)} /></header>
    <div ref={box} className="leaves" onScroll={scroll} onClick={press} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(e) } }}>{Array.from({ length: LAST }, (_, i) => <section key={i} aria-hidden={i + 1 !== p} inert={i + 1 !== p || undefined}>{Math.abs(i + 1 - p) < 2 && <LeafView r={rw.id} p={i + 1} glyphs={pack} sel={sel} now={now} marked={marked} />}</section>)}</div>
    <footer className="leaf-foot"><Button look="plain" size="icon" icon={ChevronRight} aria-label="الصفحة السابقة" disabled={p === 1} onClick={() => to(p - 1, true)} />
      <button type="button" className="press min-h-11 min-w-16 rounded-full px-4 text-[1.05rem] font-semibold" aria-label={`الصفحة ${ar(p)}، اذهب إلى صفحة`} onClick={() => showSheet('اذهب إلى صفحة', <Jump p={p} to={n => { closeSheet(); to(n) }} />)}>{ar(p)}</button>
      <Button look="plain" size="icon" icon={ChevronLeft} aria-label="الصفحة التالية" disabled={p === LAST} onClick={() => to(p + 1, true)} /></footer>
    {panel && sel && (rw.id !== 'hafs' ? <GuestPanel at={sel} pack={pack} rw={rw} top={top} close={() => { show(false); select(null) }} /> : <Panel at={sel} top={top} close={() => { show(false); select(null) }} tafsir={tafsir} setTafsir={setTafsir} />)}
  </div>
}
function useMarked(all: Mark[], rid: string): Set<string> { const marks = all.map(m => markOf(m.id)).filter(m => m.r === rid).map(m => `${m.s}:${m.v}`), k = marks.join(), r = useRef<[string, Set<string>]>(['', new Set()]); if (r.current[0] !== k) r.current = [k, new Set(marks)]; return r.current[1] }
