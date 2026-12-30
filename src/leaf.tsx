import { ArrowRight, BookMarked, BookOpenText, Bookmark, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Columns2, Copy, Download, Eye, EyeOff, Languages, ListOrdered, Maximize2, Mic, Minus, Pencil, Play, Plus, ScrollText, Search, StickyNote, Trash2, Type, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { canSave, isGuestSaved, player, playGuest, playOn, saveGuestSura, stop } from './audio.ts'
import { ask, Button, Group, LinkButton, Options, Page, pick, pickReciter, Row, SearchBox, Segmented, Skeleton, Switch, useStore } from './components.tsx'
import { ar, digits, plain, SURAS } from './data.ts'
import type { Mark } from './db.ts'
import { noteFor, openVerse, verseName } from './mushaf.tsx'
import { ayahTextIn, canKeep, countIn, firstOn, fontsFor, glyphFont, holds, JUZ, juzOf, keepAll, keptFonts, LAST, loadGlyph, loadText, pageOf, ready, surasOn, TEXT_FONT, textQuery, useGlyphs, type Leaf, type Line, type Pack } from './pages.ts'
import { erase, qc, setSetting, suraQuery, useSetting, useTable, write } from './query.ts'
import { canRiwaya, familyOf, loadRiwaya, markId, markOf, MISSING, own, RIWAYAT, riwayaOf, useRiwaya, useRiwayaPack, type Riwaya, type Voice } from './riwaya.ts'
import { Tafsir } from './tafsir.tsx'
import { closeSheet, cn, copyText, go, route, sheet, showSheet, toast } from './ui.ts'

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
const LineView = memo(function LineView({ line, face, r, f, sel, now, marked, firstTab, peeked }: { line: Line; face: 'glyph' | 'text'; r: string; f: number; sel: Ref | null; now: Ref | null; marked: Set<string>; firstTab: Set<string>; peeked: Set<string> }) {
  const font = (n: number): React.CSSProperties => ({ fontFamily: face === 'glyph' ? `'${glyphFont(n)}'` : r === 'hafs' ? `'${TEXT_FONT}', 'Amiri Quran', serif` : `'${familyOf(r)}'` })
  if (line[0] === 'h') return <div className="ml head"><span style={font(0)}>{line[2]}</span></div>
  if (line[0] === 'b') return <div className="ml mid"><span style={font(1)}>{line[1]}</span></div>
  return <div className="ml"><span className={cn('fit', face === 'glyph' && 'glyphs')} style={font(f)}>{line[1].map(([s, v, t], i) => {
    const k = `${s}:${v}`, isFirst = firstTab.has(k)
    if (isFirst) firstTab.delete(k)
    return <span key={`${k}:${i}`} role="button" tabIndex={isFirst ? 0 : -1} aria-label={verseName(s, v)} data-s={s} data-v={v} className={cn('run', marked.has(k) && 'marked', peeked.has(k) && 'peek', same(now, s, v) && 'now', same(sel, s, v) && 'sel')}>{t}{face === 'text' && i < line[1].length - 1 ? ' ' : ''}</span>
  })}</span></div>
})
const LeafView = memo(function LeafView({ p, r, glyphs, sel, now, marked, hifz, peeked, size }: { p: number; r: string; glyphs: Pack; sel: Ref | null; now: Ref | null; marked: Set<string>; hifz: boolean; peeked: Set<string>; size: number }) {
  const leaf = glyphs.pages[p - 1], face = useFace(leaf, r), other = r !== 'hafs', text = useQuery({ ...textQuery, enabled: !other && face === 'text' }).data, box = useRef<HTMLDivElement>(null)
  const lines = other || face === 'glyph' ? leaf.l : face === 'text' ? text?.pages[p - 1].l : undefined, suras = surasOn(glyphs, p)
  const firstTab = new Set<string>()
  if (lines) for (const l of lines) if (l[0] === 't') for (const [s, v] of l[1]) firstTab.add(`${s}:${v}`)
  // عرض السطر في المطبوع ثابت. نملأ عرض الشاشة به، ونقرّب كل سطر إلى الهامش كما في الورق
  useLayoutEffect(() => {
    const el = box.current; if (!el || !lines) return
    const fit = (): void => {
      const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return
      const maxW = w / (p < 3 ? 14.2 : 16.5)
      const base = Math.min(maxW, h / (Math.max(lines.length, 15) * 1.5) * (matchMedia('(min-width: 64rem)').matches ? 1 : 1.25))
      const em = Math.min(base * size, maxW)
      el.style.fontSize = `${em}px`
      const row = el.querySelector('.ml:has(.fit)')?.clientHeight; if (row) el.style.setProperty('--row', `${row}px`) // التظليل بارتفاع السطر تمامًا
      if (p < 3) return
      const full = Math.min(em * 16.1, w)
      el.querySelectorAll<HTMLElement>('.fit').forEach(x => { x.style.transform = ''; x.style.wordSpacing = ''; const n = x.offsetWidth, gaps = (x.textContent ?? '').trim().split(/[ \u00a0]/).length - 1
        if (face === 'text' && n < full && n > full * .7 && gaps > 0) x.style.wordSpacing = `${(full - n) / gaps}px`
        else if (n > full * .93) x.style.transform = `scaleX(${full / n})` })
    }
    fit(); if (!('ResizeObserver' in window)) return
    const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect()
  }, [lines, face, p, size])
  return <article className="leaf" aria-label={`الصفحة ${ar(p)}`}>
    <header className="leaf-top"><span className="truncate">{suras.map(s => SURAS[s - 1]).join('، ')}</span>{hifz && <span className="shrink-0 rounded-full bg-gold/15 px-2.5 py-0.5 text-[.78rem] font-semibold text-gold">وضع التسميع</span>}{other && <span className="shrink-0 font-semibold text-gold">رواية {riwayaOf(r).short}</span>}<span className="shrink-0">الجزء {ar(juzOf(p))}</span></header>
    <div ref={box} className={cn('leaf-lines', p < 3 && 'opening', hifz && 'hifz')} lang="ar">{lines ? lines.map((l, i) => <LineView key={i} line={l} face={face as 'glyph' | 'text'} r={r} f={leaf.f ?? 0} sel={sel} now={now} marked={marked} firstTab={firstTab} peeked={peeked} />) : leaf.l.map((_, i) => <div key={i} className="ml"><span className="ghost" /></div>)}</div>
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
function SaveGuestSura({ rw, voice, s }: { rw: Riwaya; voice: Voice; s: number }) {
  const [busy, setBusy] = useState(false), g = { ...voice, r: rw.id }
  const saved = useQuery({ queryKey: ['saved-guest', rw.id, voice.id, s], queryFn: () => isGuestSaved(g, s) }).data
  if (!canSave()) return null
  if (saved) return <Row icon={CircleCheck} title={`صوت ${SURAS[s - 1]} محفوظ`} sub={`تسمعها بلا إنترنت بصوت ${voice.name}`} />
  const run = (): void => {
    if (busy) return
    setBusy(true)
    saveGuestSura(g, s).then(() => toast(`حُفظ صوت سورة ${SURAS[s - 1]}`), () => toast('تعذّر حفظ الصوت. تأكد من الإنترنت والمساحة.'))
      .finally(() => { setBusy(false); void qc.invalidateQueries({ queryKey: ['saved-guest'] }); void qc.invalidateQueries({ queryKey: ['saved'] }) })
  }
  return <Row icon={Download} title={busy ? 'يحفظ صوت السورة…' : `احفظ صوت ${SURAS[s - 1]}`} sub={`ملف واحد بصوت ${voice.name} بلا إنترنت`} end={<span />} onClick={run} />
}
/* ---------- الروايات ومقارنتها ---------- */
/** الآية التي نبقى عليها حين تتبدل الرواية، برقمها في حفص */
let carry: Ref | null = null
const toHafs = (pack: Pack, [s, v]: Ref): Ref => [s, pack.to?.[s - 1][v - 1] ?? v]
const fromHafs = (pack: Pack, [s, v]: Ref): Ref => [s, pack.from?.[s - 1][v - 1] ?? v]
function swap(r: string, at: Ref): void { stop(); carry = at; setSetting('riwaya', r) }
const pickRiwaya = (now: string, at: Ref): void => showSheet('الرواية', <><Options label="الرواية" value={now} options={RIWAYAT.map(x => ({ value: x.id, label: x.name }))} onChange={r => { if (r !== now) swap(r, at) }} />
  <p className="mt-4 px-1 text-[.95rem] text-muted-foreground">لكل رواية نصها وخطها وصفحاتها من مجمع الملك فهد، وتلاوتها بها. تُحمّل أول مرة (نحو نصف ميغابايت) ثم تفتح بلا إنترنت، أما التلاوة فتحتاج إلى إنترنت.</p>
  <p className="mt-2.5 px-1 text-[.95rem] text-muted-foreground">بقي من القراءات السبع {MISSING}: لم نجد لها نصًا منشورًا من جهة معروفة، فتركناها.</p></>)
const useVoice = (rw: Riwaya) => { const [id, set] = useSetting(own('voice', rw.id), ''); return [rw.voices.find(v => v.id === id) ?? rw.voices[0], set] as const }

function CompareSheet({ hafs }: { hafs: Ref }) {
  const [s, v] = hafs, hafsWords = useQuery(suraQuery(s)).data?.[v - 1], [extra, setExtra] = useState<Record<string, Pack>>({}), [loading, setLoading] = useState<Record<string, boolean>>({})
  const loadOne = (id: string): void => {
    if (loading[id]) return
    setLoading(x => ({ ...x, [id]: true }))
    loadRiwaya(id).then(p => { qc.setQueryData(['riwaya', id], p); setExtra(x => ({ ...x, [id]: p })) }, () => toast('تعذّر تحميل هذه الرواية. تأكد من الإنترنت.'))
      .finally(() => setLoading(x => ({ ...x, [id]: false })))
  }
  const hafsText = hafsWords?.map(w => w.text).join(' ')
  return <div className="grid gap-3">
    <p className="text-[.95rem] text-muted-foreground">المقارنة لآية {verseName(s, v)} (بترقيم حفص). نص كل رواية من مجمع الملك فهد وخطه مستقل تمامًا.</p>
    <article className="rounded-3xl bg-secondary/60 px-4 py-3.5"><p className="mb-1 flex justify-between text-[.9rem] font-semibold"><span>حفص عن عاصم</span><span className="text-muted-foreground">آية {ar(v)}</span></p><p className="quran-face text-[1.6rem] leading-[2]" lang="ar">{hafsText || '…'}</p></article>
    {RIWAYAT.filter(r => r.id !== 'hafs').map(rw => {
      const pack = extra[rw.id] ?? qc.getQueryData<Pack>(['riwaya', rw.id])
      if (!pack) return <div key={rw.id} className="flex items-center justify-between gap-3 rounded-3xl bg-secondary/40 px-4 py-3"><span className="font-semibold">{rw.name}</span><Button size="sm" disabled={!!loading[rw.id]} onClick={() => loadOne(rw.id)}>{loading[rw.id] ? 'يحمّل…' : 'اعرضها'}</Button></div>
      const [, rv] = fromHafs(pack, [s, v]), txt = ayahTextIn(pack, s, rv)
      return <article key={rw.id} className="rounded-3xl bg-secondary/60 px-4 py-3.5"><p className="mb-1 flex justify-between text-[.9rem] font-semibold"><span>{rw.name}</span><span className="text-muted-foreground">آية {ar(rv)}</span></p><p className="text-[1.6rem] leading-[2]" lang="ar" style={{ fontFamily: `'${familyOf(rw.id)}'` }}>{txt}</p></article>
    })}
  </div>
}
const openCompare = (hafs: Ref): void => showSheet('مقارنة الروايات', <CompareSheet hafs={hafs} />)

function FontSizeSheet({ readerHref }: { readerHref?: string }) {
  const [size, setSize] = useSetting('size', 1)
  const clamp = (n: number): number => Math.round(Math.min(1.6, Math.max(0.8, n)) * 10) / 10
  return <div className="grid gap-4 pb-2">
    <div className="flex items-center justify-between gap-3">
      <Button look="soft" size="icon" icon={Minus} aria-label="تصغير خط القرآن" disabled={size <= 0.8} onClick={() => setSize(clamp(size - 0.1))} />
      <b className="min-w-16 text-center text-[1.25rem]">{ar(Math.round(size * 100))}٪</b>
      <Button look="soft" size="icon" icon={Plus} aria-label="تكبير خط القرآن" disabled={size >= 1.6} onClick={() => setSize(clamp(size + 0.1))} />
    </div>
    <div className="flex items-center gap-3 px-1">
      <Type className="size-4 text-muted-foreground" aria-hidden />
      <input type="range" min=".8" max="1.6" step=".1" value={size} aria-label="حجم خط القرآن" onChange={e => setSize(+e.target.value)} className="size-range flex-1" />
      <Type className="size-7 text-muted-foreground" aria-hidden />
    </div>
    <div className="rounded-2xl bg-secondary/55 px-4 py-3 text-center ring-1 ring-border/70">
      <p className="quran" lang="ar">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِيمِ</p>
    </div>
    {size > 1 && <p className="px-1 text-center text-[.92rem] leading-relaxed text-muted-foreground">صفحات المصحف تحافظ على ١٥ سطرًا في عرض الشاشة حتى لا تُقصّ الكلمات. لتكبير الخط أكثر مع التفاف السطور افتح وضع القراءة.</p>}
    {readerHref && <Button look="main" size="wide" icon={BookOpenText} onClick={() => go(readerHref)}>افتح في وضع القراءة (خط مرن)</Button>}
    {size !== 1 && <Button look="plain" size="sm" className="justify-self-center" onClick={() => setSize(1)}>إعادة الحجم الافتراضي (١٠٠٪)</Button>}
  </div>
}
const openFontSize = (readerHref?: string): void => showSheet('حجم خط القرآن', <FontSizeSheet readerHref={readerHref} />)

function Menu({ pack, p, rw }: { pack: Pack; p: number; rw: Riwaya }) {
  const { reciter } = useStore(player), [s, v] = firstOn(pack, p), [voice, setVoice] = useVoice(rw)
  const [size] = useSetting('size', 1)
  const [hifz, setHifz] = useSetting('hifz', false), [calm, setCalm] = useSetting('calm', false), [spread, setSpread] = useSetting('spread', false)
  const choose = <Row icon={BookOpenText} title="الرواية" value={rw.name} onClick={() => pickRiwaya(rw.id, toHafs(pack, [s, v]))} />
  const modes = <Group className="mt-3 bg-secondary/60!">
    <Row icon={Type} title="حجم خط القرآن" value={`${ar(Math.round(size * 100))}٪`} onClick={() => openFontSize(rw.id === 'hafs' ? `s-${s}-${v}` : undefined)} />
    <Row icon={hifz ? EyeOff : Eye} title="إخفاء الآيات للتسميع" sub="تُكشف الآية عند الضغط عليها" end={<Switch label="إخفاء الآيات للتسميع" checked={hifz} onChange={setHifz} />} />
    <Row icon={Maximize2} title="وضع القراءة الهادئة" sub="اضغط موضعًا فارغًا لإخفاء الأشرطة" end={<Switch label="وضع القراءة الهادئة" checked={calm} onChange={setCalm} />} />
    <Row icon={Columns2} title="صفحتان متقابلتان" sub="على الشاشات العريضة فقط" end={<Switch label="صفحتان متقابلتان" checked={spread} onChange={setSpread} />} />
  </Group>
  if (rw.id !== 'hafs') return <><Group className="bg-secondary/60!">{choose}<Row icon={ListOrdered} title="فهرس السور" onClick={() => go('index')} /><Row icon={Mic} title="القارئ" value={voice.name} onClick={rw.voices.length > 1 ? () => pick('القارئ', voice.id, rw.voices.map(x => ({ value: x.id, label: x.name })), x => { stop(); setVoice(x) }) : undefined} /><SaveGuestSura rw={rw} voice={voice} s={s} /></Group>
    {modes}
    <p className="mt-4 px-1 text-[.95rem] text-muted-foreground">رواية {rw.name}، بنص مجمع الملك فهد وخطه وترقيم آياته. صفحاتها محفوظة على جهازك.</p>
    <p className="mt-2.5 px-1 text-[.95rem] text-muted-foreground">الإعراب والتفسير وصوت الكلمة الواحدة في التطبيق لرواية حفص وحدها.{!voice.read && ' وتلاوة هذه الرواية بلا توقيت للآيات، فتُسمع السورة من أولها.'}</p></>
  return <><Group className="bg-secondary/60!">{canRiwaya() && choose}<Row icon={ListOrdered} title="فهرس السور" onClick={() => go('index')} /><Row icon={BookOpenText} title="الإعراب كلمة كلمة" sub={`من ${verseName(s, v)}`} onClick={() => go(`s-${s}-${v}`)} /><Row icon={Mic} title="القارئ" value={reciter.name} onClick={pickReciter} /><KeepMushaf /></Group>
    {modes}
    <p className="mt-4 px-1 text-[.95rem] text-muted-foreground">مصحف المدينة، رواية حفص عن عاصم. الصفحات والأسطر كما في المطبوع.</p></>
}

function Jump({ pack, p, to }: { pack: Pack; p: number; to: (n: number) => void }) {
  const [tab, setTab] = useState<'page' | 'sura'>('page'), [t, type] = useState(''), [q, setQ] = useState(''), n = digits(t), k = plain(q)
  return <div>
    <div className="mb-4"><Segmented label="الانتقال حسب" value={tab} options={[['page', 'الصفحة والجزء'], ['sura', 'السورة']]} onChange={setTab} /></div>
    {tab === 'page' ? <form onSubmit={e => { e.preventDefault(); if (n >= 1 && n <= LAST) to(n); else toast('اكتب رقمًا من ١ إلى ٦٠٤') }}>
      <div className="flex gap-2.5"><input value={t} onChange={e => type(e.target.value)} inputMode="numeric" autoComplete="off" aria-label="رقم الصفحة" placeholder={`من ١ إلى ${ar(LAST)}`} className="min-h-13 min-w-0 flex-1 rounded-2xl bg-secondary px-4 text-[1.1rem] outline-none focus:ring-2 focus:ring-ring" /><Button look="main" type="submit">افتح</Button></div>
      <h3 className="mt-6 mb-2.5 font-semibold">الأجزاء</h3><div className="grid grid-cols-[repeat(auto-fill,minmax(3.4rem,1fr))] gap-2">{JUZ.map((x, i) => <button key={x} type="button" aria-label={`الجزء ${ar(i + 1)}`} onClick={() => to(x)} className={cn('press min-h-13 rounded-2xl text-[1.1rem]', juzOf(p) === i + 1 ? 'bg-primary font-semibold text-primary-foreground' : 'bg-secondary')}>{ar(i + 1)}</button>)}</div></form>
      : <><SearchBox value={q} onChange={setQ} label="ابحث عن سورة" className="mb-3 bg-secondary!" /><Group role="listbox" aria-label="السور">{SURAS.map((name, i) => ({ name, s: i + 1 })).filter(x => !k || plain(x.name).includes(k) || String(x.s) === q.trim()).map(x => <button key={x.s} type="button" role="option" aria-selected={false} className="row flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-start" onClick={() => to(pageOf(pack, x.s, 1))}><span><b className="me-2 text-gold">{ar(x.s)}</b>{x.name}</span><span className="text-[.92rem] text-muted-foreground">ص {ar(pageOf(pack, x.s, 1))}</span></button>)}</Group></>}
  </div>
}

/* ---------- ما يُفعل بآية ---------- */
const Act = ({ icon: Icon, label, run, lit = false }: { icon: typeof Play; label: string; run: () => void; lit?: boolean }) => <button type="button" className={cn('press grid flex-1 place-items-center gap-1 rounded-2xl py-2 text-[.85rem]', lit && 'text-gold')} aria-pressed={lit} onClick={run}><Icon className={cn('size-5.5', lit && Icon === Bookmark && 'fill-current')} aria-hidden />{label}</button>
function Panel({ at: [s, v], top, close, tafsir, setTafsir, panelRef }: { at: Ref; top: boolean; close: () => void; tafsir: boolean; setTafsir: (v: boolean) => void; panelRef: React.RefObject<HTMLElement | null> }) {
  const marks = useTable('marks'), notes = useTable('notes'), mark = marks.find(m => m.id === `${s}:${v}`), noted = notes.some(n => n.ref === `${s}:${v}`), on = useStore(player).key === `p${s}:${v}`
  const act = (icon: typeof Play, label: string, run: () => void, lit = false): React.ReactNode => <Act {...{ icon, label, run, lit }} />
  const copyAyah = async (): Promise<void> => { const words = (await qc.fetchQuery(suraQuery(s)))[v - 1]; if (words) await copyText(`${words.map(w => w.text).join(' ')} (${verseName(s, v)})`, 'نُسخت الآية') }
  return <section ref={panelRef} tabIndex={-1} className={cn('ayah-panel glass-thick outline-none', top && 'up')} aria-label={`آية ${verseName(s, v)}`}>
    <div className="flex items-center ps-2"><b className="flex-1 text-[1.1rem]">{verseName(s, v)}</b><Button look="plain" size="icon" icon={Copy} aria-label="انسخ الآية" onClick={() => void copyAyah()} />{canRiwaya() && <Button look="plain" size="icon" icon={Languages} aria-label="قارن الروايات" onClick={() => openCompare([s, v])} />}<Button look="plain" size="icon" icon={X} aria-label="أغلق خيارات الآية" onClick={close} /></div>
    <div className="mt-1 flex border-t border-border/60 pt-1">{act(Play, on ? 'أوقف' : 'اقرأ من هنا', () => { if (on) stop(); else { playOn(s, v); if (!tafsir) close() } }, on)}{act(ScrollText, 'التفسير', () => setTafsir(!tafsir), tafsir)}{act(BookOpenText, 'الإعراب', () => void openVerse(s, v))}{act(Bookmark, 'علامة', () => { if (mark) void erase('marks', mark.id).then(() => toast('أُزيلت العلامة')); else setMark(s, v) }, !!mark)}{act(StickyNote, 'ملاحظة', () => noteFor(`${s}:${v}`), noted)}</div>
    {tafsir && <div className="panel-tafsir"><Tafsir key={`${s}:${v}`} s={s} v={v} /></div>}
  </section>
}

/** آية في رواية غير حفص: لا نعرض هنا إعرابًا ولا تفسيرًا، بل نفتح الآية المقابلة في حفص */
function GuestPanel({ at: [s, v], pack, rw, top, close, panelRef }: { at: Ref; pack: Pack; rw: Riwaya; top: boolean; close: () => void; panelRef: React.RefObject<HTMLElement | null> }) {
  const id = markId(rw.id, s, v), mark = useTable('marks').find(m => m.id === id), on = useStore(player).key === `p${id}`, [voice] = useVoice(rw), h = toHafs(pack, [s, v])
  const copyAyah = (): void => { const txt = ayahTextIn(pack, s, v); if (txt) void copyText(`${txt} (${verseName(s, v)}، رواية ${rw.short})`, 'نُسخت الآية') }
  return <section ref={panelRef} tabIndex={-1} className={cn('ayah-panel glass-thick outline-none', top && 'up')} aria-label={`آية ${verseName(s, v)}`}>
    <div className="flex items-center ps-2"><b className="flex-1 text-[1.1rem]">{verseName(s, v)}</b><Button look="plain" size="icon" icon={Copy} aria-label="انسخ الآية" onClick={copyAyah} /><Button look="plain" size="icon" icon={Languages} aria-label="قارن الروايات" onClick={() => openCompare(h)} /><Button look="plain" size="icon" icon={X} aria-label="أغلق خيارات الآية" onClick={close} /></div>
    <div className="mt-1 flex border-t border-border/60 pt-1"><Act icon={Play} label={on ? 'أوقف' : voice.read ? 'اقرأ من هنا' : 'اسمع السورة'} lit={on} run={() => { if (on) stop(); else { playGuest({ ...voice, r: rw.id }, s, v, n => countIn(pack, n)); close() } }} /><Act icon={Bookmark} label="علامة" lit={!!mark} run={() => { if (mark) void erase('marks', id).then(() => toast('أُزيلت العلامة')); else setMark(s, v, '', rw.id) }} /><Act icon={BookOpenText} label="افتحها في حفص" run={() => swap('hafs', h)} /></div>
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
  const [p, turn] = useState(start), [sel, select] = useState<Ref | null>(ayah ?? null), [panel, show] = useState(false), [top, up] = useState(false), [tafsir, setTafsir] = useState(false)
  const [hifz] = useSetting('hifz', false), [calm] = useSetting('calm', false), [spread] = useSetting('spread', false), [size] = useSetting('size', 1)
  const [barsOff, setBarsOff] = useState(false), [peeked, setPeeked] = useState<Set<string>>(() => new Set())
  const box = useRef<HTMLDivElement>(null), cur = useRef(start), panelRef = useRef<HTMLElement | null>(null), opener = useRef<HTMLElement | null>(null)
  const dirty = useRef<{ p: number; s: number; v: number } | null>(null)
  const marks = useTable('marks'), marked = useMarked(marks, rw.id), play = useStore(player), t = play.track, mine = play.guest === (rw.id === 'hafs' ? '' : rw.id), now: Ref | null = t && mine && !t.basmala && !t.w && !t.whole ? [t.s, t.v] : null
  const isSpread = spread && typeof matchMedia !== 'undefined' && matchMedia('(min-width: 64rem)').matches
  const closePanel = useCallback((): void => { show(false); select(null); opener.current?.focus?.(); opener.current = null }, [])
  const flushPos = useCallback((): void => {
    const d = dirty.current; if (!d) return
    dirty.current = null
    setSetting(own('last', rw.id), `${d.s}:${d.v}`)
    setSetting(own('page', rw.id), d.p)
  }, [rw.id])
  const to = useCallback((n: number, smooth = false): void => {
    const x = Math.min(Math.max(n, 1), LAST), el = box.current, glide = smooth && Math.abs(x - cur.current) <= 1
    if (!glide || !el?.clientWidth) { cur.current = x; turn(x) } // عند الانزلاق يتغير الرقم مع حركة الصفحة نفسها
    el?.scrollTo?.({ left: -(x - 1) * el.clientWidth, behavior: glide ? 'smooth' : 'instant' })
  }, [])
  useLayoutEffect(() => { carry = null; to(start); const el = box.current; if (!el || !('ResizeObserver' in window)) return; let w = el.clientWidth; const o = new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; to(cur.current) } }); o.observe(el); return () => o.disconnect() }, [])
  useEffect(() => {
    left = { hash: route.get().hash, p }
    const [s, v] = firstOn(pack, p)
    dirty.current = { p, s, v }
    const id = setTimeout(flushPos, 400); return () => clearTimeout(id)
  }, [p, pack, flushPos])
  useEffect(() => () => flushPos(), [flushPos])
  useEffect(() => { if (!hifz && peeked.size) setPeeked(new Set()) }, [hifz])
  // نقلب الصفحة مع القارئ إن كان المستخدم واقفًا على الصفحة التي تُتلى
  const heard = useRef(0), key = now ? `${now[0]}:${now[1]}` : ''
  useEffect(() => { if (!now || !play.key.startsWith('p')) { heard.current = 0; return } const n = holds(pack, cur.current, ...now) ? cur.current : pageOf(pack, ...now); if (heard.current && n !== heard.current && cur.current === heard.current) to(n, true); heard.current = n }, [key, play.key])
  useEffect(() => { const f = (e: KeyboardEvent): void => { if (sheet.get()?.open || (e.target as Element).closest?.('input, textarea')) return; if (e.key === 'ArrowLeft') to(cur.current + (isSpread ? 2 : 1), true); else if (e.key === 'ArrowRight') to(cur.current - (isSpread ? 2 : 1), true); else if (e.key === 'Escape') closePanel() }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [to, isSpread, closePanel])
  const scroll = (): void => { const el = box.current; if (!el?.clientWidth) return; const n = Math.round(Math.abs(el.scrollLeft) / el.clientWidth) + 1; if (n !== cur.current) { cur.current = n; turn(n); show(false); select(null) } }
  const press = (e: MouseEvent | React.KeyboardEvent, byKey = false): void => {
    const r = (e.target as Element).closest<HTMLElement>('.run')
    if (!r) { if (panel) { show(false); select(null) } else if (calm) setBarsOff(b => !b); return }
    const a: Ref = [+r.dataset.s!, +r.dataset.v!], ak = `${a[0]}:${a[1]}`
    if (hifz && !peeked.has(ak)) { setPeeked(prev => new Set(prev).add(ak)); return }
    if (panel && same(sel, ...a)) { closePanel(); return }
    opener.current = byKey ? r : null
    up(r.getBoundingClientRect().bottom > innerHeight * .5); select(a); show(true)
    if (byKey) requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }))
  }
  const open = (s: number, v: number): void => { closeSheet(); to(pageOf(pack, s, v)); select([s, v]) }
  const revealPage = (): void => {
    const keys = pack.pages[p - 1].l.flatMap(l => (l[0] === 't' ? l[1].map(([s, v]) => `${s}:${v}`) : []))
    const allOpen = keys.every(k => peeked.has(k))
    setPeeked(prev => { const next = new Set(prev); keys.forEach(k => (allOpen ? next.delete(k) : next.add(k))); return next })
  }
  const title = surasOn(pack, p).map(s => SURAS[s - 1])[0], [fs, fv] = firstOn(pack, p)
  const allRevealed = hifz && pack.pages[p - 1].l.every(l => l[0] !== 't' || l[1].every(([s, v]) => peeked.has(`${s}:${v}`)))
  return <div className={cn('mushaf page', calm && 'calm', barsOff && calm && 'bars-hidden', isSpread && 'spread')}><h1 className="sr-only">المصحف</h1>
    <header className="mushaf-bar"><LinkButton look="plain" size="icon" icon={ArrowRight} aria-label="الرئيسية" href="#home" />
      <Button look="plain" size="sm" className="min-w-0 px-2! font-semibold text-foreground!" aria-label="خيارات المصحف" onClick={() => showSheet('المصحف', <Menu rw={rw} pack={pack} p={cur.current} />)}><span className="truncate">{title}</span><ChevronDown className="size-4.5 shrink-0" aria-hidden /></Button>
      {hifz && <Button look="plain" size="sm" icon={allRevealed ? EyeOff : Eye} aria-label={allRevealed ? 'أخفِ الصفحة' : 'أظهر الصفحة'} onClick={revealPage} />}
      {rw.id === 'hafs' ? <LinkButton size="sm" className="ms-auto" href={`#s-${sel?.[0] ?? fs}-${sel?.[1] ?? fv}`}>إعراب</LinkButton> : <Button size="sm" className="ms-auto" aria-label={`الرواية ${rw.name}، غيّرها`} onClick={() => pickRiwaya(rw.id, toHafs(pack, sel ?? firstOn(pack, cur.current)))}>{rw.short}</Button>}<Button look="plain" size="icon" icon={Type} aria-label="حجم خط القرآن" onClick={() => openFontSize(rw.id === 'hafs' ? `s-${sel?.[0] ?? fs}-${sel?.[1] ?? fv}` : undefined)} /><LinkButton look="plain" size="icon" icon={Search} aria-label="ابحث عن آية" href="#index" /><Button look="plain" size="icon" icon={BookMarked} aria-label="العلامات" onClick={() => showSheet('العلامات', <MarkList r={rw.id} pack={pack} p={cur.current} open={open} />)} /></header>
    <div ref={box} className="leaves" onScroll={scroll} onClick={e => press(e, false)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(e, true) } }}>{Array.from({ length: LAST }, (_, i) => {
      const pn = i + 1, active = pn === p
      return <section key={i} aria-hidden={!active} inert={!active || undefined}>{Math.abs(pn - p) < 2 && (isSpread && active && pn < LAST ? <div className="spread-pair"><LeafView r={rw.id} p={pn} glyphs={pack} sel={sel} now={now} marked={marked} hifz={hifz} peeked={peeked} size={size} /><LeafView r={rw.id} p={pn + 1} glyphs={pack} sel={sel} now={now} marked={marked} hifz={hifz} peeked={peeked} size={size} /></div> : <LeafView r={rw.id} p={pn} glyphs={pack} sel={sel} now={now} marked={marked} hifz={hifz} peeked={peeked} size={size} />)}</section>
    })}</div>
    <footer className="leaf-foot"><div className="mushaf-progress" aria-hidden><span style={{ width: `${((p / LAST) * 100).toFixed(2)}%` }} /></div>
      <Button look="plain" size="icon" icon={ChevronRight} aria-label="الصفحة السابقة" disabled={p === 1} onClick={() => to(p - (isSpread ? 2 : 1), true)} />
      <button type="button" className="press min-h-11 min-w-16 rounded-full px-4 text-[1.05rem] font-semibold" aria-label={`الصفحة ${ar(p)}، اذهب إلى صفحة`} onClick={() => showSheet('اذهب إلى صفحة', <Jump pack={pack} p={p} to={n => { closeSheet(); to(n) }} />)}>{isSpread && p < LAST ? `${ar(p)}–${ar(p + 1)}` : ar(p)}</button>
      <Button look="plain" size="icon" icon={ChevronLeft} aria-label="الصفحة التالية" disabled={p >= LAST} onClick={() => to(p + (isSpread ? 2 : 1), true)} /></footer>
    {panel && sel && (rw.id !== 'hafs' ? <GuestPanel panelRef={panelRef} at={sel} pack={pack} rw={rw} top={top} close={closePanel} /> : <Panel panelRef={panelRef} at={sel} top={top} close={closePanel} tafsir={tafsir} setTafsir={setTafsir} />)}
  </div>
}
function useMarked(all: Mark[], rid: string): Set<string> { const marks = all.map(m => markOf(m.id)).filter(m => m.r === rid).map(m => `${m.s}:${m.v}`), k = marks.join(), r = useRef<[string, Set<string>]>(['', new Set()]); if (r.current[0] !== k) r.current = [k, new Set(marks)]; return r.current[1] }
