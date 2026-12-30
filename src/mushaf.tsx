import { useQuery } from '@tanstack/react-query'
import { AudioLines, Bookmark, BookOpenText, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Copy, Download, Link2, ListOrdered, Mic, Minus, Palette, Play, Plus, Search, SquarePen, StickyNote, Type, X } from 'lucide-react'
import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { canSave, isSaved, player, playFrom, playVerse, playWord, playWords, saveSura, stop } from './audio.ts'
import { Button, Group, Listen, Page, pickReciter, Row, SearchBox, SizeBar, Switch, useStore, ask, Heading } from './components.tsx'
import { listenIrab } from './listen.tsx'
import { ar, COUNTS, plain, SURAS, type Seg, type Sura, type Word } from './data.ts'
import { uid } from './db.ts'
import { irabWord, morph, POS_AR, tint, verseArcs, type SyntaxArc } from './irab.ts'
import { lessonsFor } from './lessons.ts'
import { erase, qc, setSetting, suraQuery, useSetting, useSura, useTable, write } from './query.ts'
import { own, useRiwaya, useRiwayaPack } from './riwaya.ts'
import { countIn } from './pages.ts'
import { findRef, formatRoot, highlightParts, normRoot, search, searchRoot } from './search.ts'
import { TafsirFold } from './tafsir.tsx'
import { cn, copyText, count, go, setSheetLabel, showSheet, toast, verses } from './ui.ts'

export const SOURCE = 'Quranic Treebank'
const BASMALA = 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِیمِ'
const LEGEND: [string, string][] = [['r', 'مرفوع'], ['n', 'منصوب'], ['j', 'مجرور'], ['z', 'مجزوم'], ['b', 'مبني'], ['h', 'حرف']]
const CASE_LABEL: Record<string, string> = Object.fromEntries(LEGEND)
export const verseName = (s: number, v: number): string => `${SURAS[s - 1]} ${ar(v)}`
export const Legend = ({ className, active, onPick }: { className?: string; active?: string; onPick?: (k: string) => void }) => <ul className={cn('legend flex flex-wrap gap-x-2 gap-y-1.5', !onPick && 'gap-x-4', className)} aria-label={onPick ? 'تصفية وتمييز حالات الإعراب' : 'معنى الخطوط تحت الكلمات'}>{LEGEND.map(([k, t]) => <li key={k}>{onPick ? <button type="button" aria-pressed={active === k} className={cn('legend-btn press', active && active !== k && 'dimmed')} onClick={() => onPick(k)}><span className={`w t-${k}`}>{t}</span></button> : <span className={`w t-${k}`}>{t}</span>}</li>)}</ul>

/** كلمات آية قابلة للضغط. مستمع واحد للآية كلها، فالسور الطويلة تبقى خفيفة */
export const Verse = memo(function Verse({ words, s, v, focus = 0, linked = 0, linkedSet, onWord, className }: { words: Word[]; s: number; v: number; focus?: number; linked?: number; linkedSet?: Set<number>; onWord?: (w: number) => void; className?: string }) {
  const press = (e: MouseEvent): void => { const b = (e.target as Element).closest<HTMLElement>('.w'); if (b) (onWord ?? (w => void openWord(s, v, w)))(+b.dataset.i!) }
  return <p className={cn('quran', className)} lang="ar" data-ref={`${s}:${v}`} onClick={press}>{words.map((w, i) => [<button key={i} type="button" data-i={i + 1} className={cn(`w t-${tint(w)}`, focus === i + 1 && 'focus', (linked === i + 1 || !!linkedSet?.has(i + 1)) && focus !== i + 1 && 'linked')}>{w.text}</button>, ' '])}</p>
})
const arcColor = (kind: string): string => (kind === 'r' || kind === 'n' || kind === 'j' || kind === 'z' ? `var(--${kind})` : 'var(--gold)')
/** شرائح نصية قابلة للنقر تكمّل أقواس الإعراب وتعمل على كل الأسطر والشاشات */
function ArcChips({ arcs, words, focus, onPick, hovered, onHover, className }: { arcs: SyntaxArc[]; words: Word[]; focus: number; onPick: (w: number) => void; hovered?: string | null; onHover?: (k: string | null) => void; className?: string }) {
  if (!arcs.length) return null
  return <div className={cn('arc-chips', className)} role="group" aria-label="روابط الإعراب في الآية">{arcs.map(a => {
    const key = `${a.from}-${a.to}`, out = a.from === focus, other = out ? a.to : a.from
    return <button key={key} type="button" className={cn('arc-chip press', hovered === key && 'hot')} style={{ '--arc': arcColor(a.kind) } as React.CSSProperties} onMouseEnter={() => onHover?.(key)} onMouseLeave={() => onHover?.(null)} onFocus={() => onHover?.(key)} onBlur={() => onHover?.(null)} onClick={() => onPick(other)}>
      <span className="arc-dot" aria-hidden />
      {out ? <><span>{a.label}</span><span aria-hidden>←</span><b className="quran-face font-normal">«{words[other - 1]?.text}»</b></>
        : <><b className="quran-face font-normal">«{words[other - 1]?.text}»</b><span className="opacity-80">({a.label})</span></>}
    </button>
  })}</div>
}
interface PlacedArc { key: string; other: number; x1: number; x2: number; y: number; h: number; label: string; color: string }
/** يعرض الآية مع أقواس SVG تربط الكلمة المحددة بعاملها ومرتبطاتها في السطر نفسه */
export function SyntaxVerse({ words, s, v, focus, onWord, className, showChips = true }: { words: Word[]; s: number; v: number; focus: number; onWord: (w: number) => void; className?: string; showChips?: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null), [hovered, setHovered] = useState<string | null>(null)
  const arcs = useMemo(() => (focus > 0 ? verseArcs(words, s, v, focus) : []), [words, s, v, focus])
  const linkedSet = useMemo(() => new Set(arcs.flatMap(a => [a.from, a.to]).filter(x => x !== focus)), [arcs, focus])
  const [geom, setGeom] = useState<{ w: number; h: number; pad: number; hasInner: boolean; items: PlacedArc[] }>({ w: 0, h: 0, pad: 0, hasInner: false, items: [] })
  useLayoutEffect(() => {
    setHovered(null)
    const el = wrapRef.current
    if (!el || !arcs.length) { setGeom({ w: 0, h: 0, pad: 0, hasInner: false, items: [] }); return }
    let alive = true, raf = 0
    const measure = (): void => {
      if (!alive || !wrapRef.current) return
      const root = wrapRef.current, box = root.getBoundingClientRect()
      if (!box.width || !box.height) { setGeom({ w: 0, h: 0, pad: 0, hasInner: false, items: [] }); return }
      const allW = [...root.querySelectorAll<HTMLElement>('.w')]
      const firstTop = allW[0]?.getBoundingClientRect().top ?? box.top
      const raw: { key: string; other: number; x1: number; x2: number; y: number; rTop: number; span: number; label: string; color: string; pillW: number; mid: number; inner: boolean }[] = []
      for (const a of arcs) {
        const e1 = root.querySelector<HTMLElement>(`[data-i="${a.from}"]`), e2 = root.querySelector<HTMLElement>(`[data-i="${a.to}"]`)
        if (!e1 || !e2) continue
        const r1 = e1.getBoundingClientRect(), r2 = e2.getBoundingClientRect()
        if (Math.abs(r1.top - r2.top) >= 18) continue
        const x1 = r1.left + r1.width / 2 - box.left, x2 = r2.left + r2.width / 2 - box.left
        const rTop = Math.min(r1.top, r2.top), pillW = Math.max(38, a.label.length * 8.2 + 16)
        raw.push({ key: `${a.from}-${a.to}`, other: a.from === focus ? a.to : a.from, x1, x2, y: rTop - box.top + 8, rTop, span: Math.abs(x2 - x1), label: a.label, color: arcColor(a.kind), pillW, mid: (x1 + x2) / 2, inner: Math.abs(rTop - firstTop) >= 18 })
      }
      const hasInner = raw.some(r => r.inner)
      if (hasInner && !root.classList.contains('has-inner-arcs')) {
        setGeom(g => ({ ...g, hasInner: true }))
        raf = requestAnimationFrame(measure)
        return
      }
      raw.sort((a, b) => a.span - b.span)
      const items: PlacedArc[] = []
      const placedBoxes: { lo: number; hi: number; pLo: number; pHi: number; y: number }[] = []
      let maxTopH = 0
      for (const r of raw) {
        const lo = Math.min(r.x1, r.x2), hi = Math.max(r.x1, r.x2)
        const pLo = r.mid - r.pillW / 2 - 6, pHi = r.mid + r.pillW / 2 + 6
        const clash = placedBoxes.filter(p => Math.abs(p.y - r.y) < 18 && (Math.max(lo, p.lo) < Math.min(hi, p.hi) || Math.max(pLo, p.pLo) < Math.min(pHi, p.pHi))).length
        let h = Math.min(28 + clash * 24, 76)
        if (r.inner) {
          const prevBottom = Math.max(...allW.map(w => w.getBoundingClientRect()).filter(b => b.bottom <= r.rTop - 2).map(b => b.bottom), -Infinity)
          const avail = Number.isFinite(prevBottom) ? r.rTop - prevBottom : 36
          if (avail < 22 || clash > 0) continue
          h = Math.min(22, Math.max(16, avail - 8))
        } else if (h > maxTopH) {
          maxTopH = h
        }
        placedBoxes.push({ lo, hi, pLo, pHi, y: r.y })
        items.push({ key: r.key, other: r.other, x1: r.x1, x2: r.x2, y: r.y, h, label: r.label, color: r.color })
      }
      setGeom({ w: box.width, h: box.height, pad: maxTopH > 0 ? Math.max(40, Math.ceil(maxTopH + 14)) : 0, hasInner, items })
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    void document.fonts?.ready?.then(measure)
    return () => { alive = false; cancelAnimationFrame(raf); ro?.disconnect() }
  }, [arcs, words, className, focus])
  return <div className="syntax-verse">
    <div ref={wrapRef} className={cn('arc-wrap relative', geom.items.length > 0 && 'has-arcs', geom.hasInner && 'has-inner-arcs')} style={geom.pad ? ({ '--arc-pad': `${geom.pad}px` } as React.CSSProperties) : undefined}>
      {geom.items.length > 0 && <svg className="arc-svg" viewBox={`0 0 ${geom.w} ${geom.h}`} aria-hidden>
        {geom.items.map(a => {
          const mid = (a.x1 + a.x2) / 2, top = Math.max(12, a.y - a.h), pillW = Math.max(38, a.label.length * 8.2 + 16)
          const isHot = hovered === a.key, isDim = hovered !== null && !isHot
          return <g key={a.key} className={cn('arc-g', isHot && 'hot', isDim && 'dim')} style={{ '--arc': a.color } as React.CSSProperties} onMouseEnter={() => setHovered(a.key)} onMouseLeave={() => setHovered(null)} onClick={() => onWord(a.other)}>
            <path className="arc-path" pathLength={1} d={`M ${a.x1} ${a.y} Q ${mid} ${top - a.h * 0.22} ${a.x2} ${a.y}`} />
            <circle className="arc-origin" cx={a.x1} cy={a.y} r={3} />
            <path className="arc-head" d={`M ${a.x2 - 4} ${a.y - 6} L ${a.x2} ${a.y + 1} L ${a.x2 + 4} ${a.y - 6}`} />
            <rect className="arc-pill" x={mid - pillW / 2} y={top - 10} width={pillW} height={20} rx={10} />
            <text className="arc-text" x={mid} y={top + 3.5} textAnchor="middle">{a.label}</text>
          </g>
        })}
      </svg>}
      <Verse words={words} s={s} v={v} focus={focus} linkedSet={linkedSet} onWord={onWord} className={className} />
    </div>
    {showChips && arcs.length > 0 && <ArcChips arcs={arcs} words={words} focus={focus} onPick={onWord} hovered={hovered} onHover={setHovered} className="mb-2" />}
  </div>
}
/** المقطع مع «أل» قبله كما يُقرأ في المصحف */
const segColor = (s: Seg): string => (s.kase ? arcColor(s.kase) : s.pos === 'V' ? arcColor(s.tense === 'i' && !/^i/.test(s.sign) ? s.mood || 'r' : 'b') : /^(PRON|DEM|REL|T|LOC)$/.test(s.pos) ? 'var(--b)' : 'var(--border)')
const shown = (w: Word, s: Seg): string => { const p = w.segs[w.segs.indexOf(s) - 1]; return p?.pos === 'DET' ? p.t + s.t : s.t }
export const formatWordIrab = (word: Word, at: string): string => `${word.text}\n` + irabWord(word, at).filter(x => x.seg.pos !== 'DET').map(x => `${shown(word, x.seg)}: ${x.lines.map(l => l.text).join('، ')}`).join('\n')
export const formatVerseIrab = (words: Word[], s: number, v: number): string => `${words.map(w => w.text).join(' ')} (${verseName(s, v)})\n\n` + words.map((w, i) => formatWordIrab(w, `${s}:${v}:${i + 1}`)).join('\n\n')
export const Irab = ({ word, at, onRef }: { word: Word; at: string; onRef?: (v: number, w: number) => void }) => <div className="grid divide-y divide-border">{irabWord(word, at).filter(x => x.seg.pos !== 'DET').map((x, i) => <div key={i} className="seg seg-mark grid grid-cols-[minmax(4.4rem,auto)_minmax(0,1fr)] items-start gap-x-4 py-3.5" style={{ '--seg-c': segColor(x.seg) } as React.CSSProperties}>
  <span className="quran-face text-[1.75rem] leading-[1.7]">{shown(word, x.seg)}</span><div className="grid gap-1.5 pt-1.5 text-[1.08rem] leading-relaxed">{x.lines.map((l, j) => {
    const token = l.refText ? `«${l.refText}»` : '', idx = onRef && l.ref && token ? l.text.indexOf(token) : -1
    if (idx < 0) return <p key={j} className={`line ${l.kind}`}>{l.text}</p>
    const [rv, rw] = l.ref!.split(':').map(Number)
    return <p key={j} className={`line ${l.kind}`}>{l.text.slice(0, idx)}<button type="button" className="ref-link" onClick={() => onRef!(rv, rw)}>{token}</button>{l.text.slice(idx + token.length)}</p>
  })}</div></div>)}</div>
const Source = () => <p className="source mt-5 text-[.95rem] text-muted-foreground">مصدر الإعراب: {SOURCE}، والصياغة العربية من التطبيق</p>

function RootHits({ root }: { root: string }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['root', normRoot(root)], queryFn: () => searchRoot(root) })
  if (isLoading) return <p className="py-4 text-muted-foreground">يبحث عن مواضع الجذر في القرآن…</p>
  if (error || !data) return <p className="py-4 text-muted-foreground">تعذّر البحث عن الجذر.</p>
  return <div className="grid gap-3">
    <p className="text-muted-foreground">{data.total ? `${data.more ? `أول ${ar(data.rows.length)} من ` : ''}${count(data.total, 'آية واحدة', 'آيتان', 'آيات', 'آية')} فيها الجذر «${formatRoot(data.root)}»` : 'لم يُعثر على آيات بهذا الجذر'}</p>
    {data.rows.length > 0 && <Group>{data.rows.map(r => <div key={`${r.s}:${r.v}:${r.w}`} className="row px-4 py-3">
      <button type="button" className="block w-full text-start" onClick={() => void openWord(r.s, r.v, r.w)}>
        <span className="quran-face block text-[1.45rem] leading-[2]">{r.text.split(' ').map((w, i) => <span key={i} className={i + 1 === r.w ? 'hit-mark rounded-md px-1' : undefined}>{w} </span>)}</span>
        <span className="text-[.92rem] text-muted-foreground">{verseName(r.s, r.v)}، كلمة «{r.word}»</span>
      </button>
    </div>)}</Group>}
  </div>
}
export function openRoot(root: string): void { showSheet(`الجذر: ${formatRoot(root)}`, <RootHits root={root} />) }

/** لوح فحص الكلمة مع شريط سياق الآية، والتمرير بالسحب أو الأسهم أو النقر على الروابط */
function WordSheet({ sura, s, startV, startW }: { sura: Sura; s: number; startV: number; startW: number }) {
  const [pos, setPos] = useState<{ v: number; w: number; dir: 0 | 1 | -1 }>({ v: startV, w: startW, dir: 0 })
  const touch = useRef<{ x: number; y: number } | null>(null), activePill = useRef<HTMLButtonElement | null>(null)
  const { v, w, dir } = pos, words = sura[v - 1], word = words?.[w - 1]
  const goWord = useCallback((nv: number, nw: number, d: 1 | -1): void => {
    if (!sura[nv - 1]?.[nw - 1]) return
    setPos({ v: nv, w: nw, dir: d })
    setSheetLabel(`${verseName(s, nv)}، الكلمة ${ar(nw)}`)
  }, [sura, s])
  const step = useCallback((d: 1 | -1): void => {
    let nv = v, nw = w + d
    const curWords = sura[v - 1]
    if (!curWords) return
    if (nw < 1) { nv--; if (nv < 1) return; nw = sura[nv - 1].length }
    else if (nw > curWords.length) { nv++; if (nv > sura.length) return; nw = 1 }
    goWord(nv, nw, d)
  }, [sura, v, w, goWord])
  useEffect(() => {
    const f = (e: KeyboardEvent): void => {
      if ((e.target as Element).closest?.('input, textarea')) return
      if (e.key === 'ArrowLeft') step(1)
      else if (e.key === 'ArrowRight') step(-1)
    }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [step])
  useEffect(() => { activePill.current?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [v, w])
  if (!words || !word) return null
  const main = word.segs.filter(x => x.pos !== 'DET'), les = [...new Map(main.flatMap(lessonsFor).map(l => [l.id, l])).values()]
  const roots = [...new Set(main.map(x => x.root).filter(Boolean))]
  const arcs = verseArcs(words, s, v, w), linked = new Set(arcs.flatMap(a => [a.from, a.to]).filter(x => x !== w))
  const hasPrev = !(v === 1 && w === 1), hasNext = !(v === sura.length && w === words.length)
  const onTouchStart = (e: React.TouchEvent): void => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }
  const onTouchEnd = (e: React.TouchEvent): void => {
    const st = touch.current; touch.current = null; if (!st) return
    const dx = e.changedTouches[0].clientX - st.x, dy = e.changedTouches[0].clientY - st.y
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1)
  }
  const caseKey = tint(word), caseC = caseKey === 'h' ? 'var(--b)' : arcColor(caseKey)
  return <div>
    <div className="word-strip mb-3" role="tablist" aria-label="كلمات الآية">{words.map((wd, idx) => {
      const i = idx + 1, active = i === w, isLink = linked.has(i)
      return <button key={i} ref={active ? activePill : undefined} type="button" role="tab" aria-selected={active} className={cn('word-pill quran-face press', active && 'focus', isLink && !active && 'linked')} onClick={() => goWord(v, i, i >= w ? 1 : -1)}>{wd.text}</button>
    })}</div>
    <div key={`${v}:${w}`} className={dir === 1 ? 'slide-next' : dir === -1 ? 'slide-prev' : 'swap'}>
      <div className="word-stage touch-pan-y" style={{ '--case-c': caseC } as React.CSSProperties} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div className="flex items-center justify-between gap-2">
          <Button look="soft" size="icon" className="bg-card! shadow-sm" icon={ChevronRight} aria-label="الكلمة السابقة" disabled={!hasPrev} onClick={() => step(-1)} />
          <p className={`quran-face word-big w t-${caseKey}`}>{word.text}</p>
          <Button look="soft" size="icon" className="bg-card! shadow-sm" icon={ChevronLeft} aria-label="الكلمة التالية" disabled={!hasNext} onClick={() => step(1)} />
        </div>
        <div className="mt-2.5 flex items-center justify-center gap-2">
          {CASE_LABEL[caseKey] && <span className="case-badge"><span className="case-swatch" aria-hidden />{CASE_LABEL[caseKey]}</span>}
          <span className="text-[.84rem] text-muted-foreground">{ar(w)} من {ar(words.length)}</span>
        </div>
      </div>
      <ArcChips arcs={arcs} words={words} focus={w} onPick={nw => goWord(v, nw, nw >= w ? 1 : -1)} className="mt-3 justify-center" />
      <div className="my-4 grid grid-cols-2 gap-2.5"><Listen look="main" className="col-span-2" icon={AudioLines} label="اسمع الكلمة وإعرابها" id={`iw${s}:${v}:${w}`} act={() => listenIrab(sura, s, v, w)} /><Listen className="px-3! text-[.95rem] whitespace-nowrap" label="اسمع الكلمة" id={`w${s}:${v}:${w}`} act={() => playWord(s, v, w)} /><Listen className="px-3! text-[.95rem] whitespace-nowrap" label="اسمع الآية" id={`v${s}:${v}`} act={() => playVerse(s, v)} /></div>
      <Irab word={word} at={`${s}:${v}:${w}`} onRef={(rv, rw) => goWord(rv, rw, rv > v || (rv === v && rw > w) ? 1 : -1)} />
      {main.some(g => morph(g)) && <div className="mt-3.5 grid gap-2">{main.map((g, i) => { const m = morph(g); return m && <div key={i} className="morph flex flex-wrap items-center gap-1.5">{main.length > 1 && <span className="text-[.88rem] font-semibold text-muted-foreground">{g.t} ({POS_AR[g.pos] ?? 'كلمة'}):</span>}{m.split('، ').map(tag => <span key={tag} className="morph-pill">{tag}</span>)}</div> })}</div>}
      {roots.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{roots.map(r => <button key={r} type="button" className="root-chip press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[.95rem] font-semibold ring-1 ring-border/70" onClick={() => openRoot(r)}><Search className="size-4 text-gold" aria-hidden />مواضع الجذر: {formatRoot(r)}</button>)}</div>}
      {les.length > 0 && <><h3 className="mt-5 mb-2.5 font-semibold">اشرح لي</h3><div className="flex flex-wrap gap-2">{les.map(l => <Button key={l.id} size="sm" className="chip" onClick={() => go(`l-${l.id}`)}>{l.title}</Button>)}</div></>}
      <Group className="mt-5 bg-secondary/60!"><Row icon={BookOpenText} title="إعراب الآية كاملة" onClick={() => void openVerse(s, v)} /><Row icon={Copy} title="انسخ إعراب الكلمة" onClick={() => void copyText(`${formatWordIrab(word, `${s}:${v}:${w}`)}\n(${verseName(s, v)})`, 'نُسخ إعراب الكلمة')} /><Row icon={SquarePen} title="اكتب ملاحظة" onClick={() => noteFor(`${s}:${v}`, `«${word.text}»: `)} /></Group>
      <Source />
    </div>
  </div>
}
export async function openWord(s: number, v: number, w: number): Promise<void> {
  const sura = await qc.fetchQuery(suraQuery(s))
  if (!sura[v - 1]?.[w - 1]) return
  showSheet(`${verseName(s, v)}، الكلمة ${ar(w)}`, <WordSheet sura={sura} s={s} startV={v} startW={w} />)
}
function VerseSheet({ sura, s, v }: { sura: Sura; s: number; v: number }) {
  const words = sura[v - 1], [focus, setFocus] = useState(0)
  const focusCard = (w: number): void => {
    setFocus(w)
    const el = document.querySelector<HTMLElement>(`.vw[data-ref="${s}:${v}:${w}"]`)
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash') }
  }
  const jumpRef = (rv: number, rw: number): void => {
    if (rv === v) { focusCard(rw); return }
    void openWord(s, rv, rw)
  }
  return <>
    <SyntaxVerse words={words} s={s} v={v} focus={focus} onWord={focusCard} />
    <div className="my-4 grid grid-cols-2 gap-2.5"><Listen look="main" className="col-span-2" icon={AudioLines} label="اسمع إعراب الآية" id={`iv${s}:${v}`} act={() => listenIrab(sura, s, v)} /><Listen label="كلمة كلمة" id={`ww${s}:${v}`} act={() => playWords(s, v, words.length)} /><Listen label="اسمع الآية" id={`v${s}:${v}`} act={() => playVerse(s, v)} /><Button className="col-span-2" size="sm" icon={Copy} onClick={() => void copyText(formatVerseIrab(words, s, v), 'نُسخ إعراب الآية')}>انسخ الآية وإعرابها</Button></div>
    {words.map((w, i) => <section key={i} className={cn('vw -mx-3 rounded-3xl px-3 pt-3', focus === i + 1 && 'say')} data-ref={`${s}:${v}:${i + 1}`}><div className="flex items-center justify-between"><button type="button" className="quran-face text-start text-[2rem] leading-[1.9]" onClick={() => setFocus(i + 1)}>{w.text}</button><Listen iconOnly look="soft" size="icon" label="اسمع" id={`w${s}:${v}:${i + 1}`} act={() => playWord(s, v, i + 1)} /></div><Irab word={w} at={`${s}:${v}:${i + 1}`} onRef={jumpRef} /></section>)}
    <Source />
  </>
}
export async function openVerse(s: number, v: number): Promise<void> {
  const sura = await qc.fetchQuery(suraQuery(s)); if (!sura[v - 1]) return
  showSheet(`إعراب ${verseName(s, v)}`, <VerseSheet sura={sura} s={s} v={v} />)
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
  const spot = findRef(q), rootQuery = /^(?:جذر\s+)?([\u0621-\u064a\u0671]{3,4})$/.exec(q.trim().replace(/[\u064b-\u065f\u0670ـ]/g, ''))?.[1]
  const hits = useQuery({ queryKey: ['search', slow], queryFn: () => search(slow), enabled: slow.length > 2 && slow === k })
  const list = SURAS.map((n, i) => ({ n, i })).filter(({ n, i }) => !k || plain(n).includes(k) || String(i + 1) === q.trim())
  return <Page title="الفهرس والبحث" up="mushaf">
    <SearchBox value={q} onChange={type} label="كلمات من آية، أو سورة ورقم آية" />
    {rw.id !== 'hafs' && <p className="mt-2.5 px-1 text-muted-foreground">تبحث بنص حفص وأرقام آياته، وتفتح النتيجة في مكانها من رواية {rw.short}.</p>}
    {spot && <Group className="spot mt-4"><Row icon={BookOpenText} title={spot.label} sub="افتحها في المصحف" href={`#${spot.to}`} /></Group>}
    {rootQuery && !spot && <Group className="mt-4"><Row icon={Search} title={`ابحث بالجذر «${formatRoot(rootQuery)}»`} sub="يعرض مواضع هذا الجذر في القرآن" onClick={() => openRoot(rootQuery)} /></Group>}
    {!k && SURAS[ls - 1] && <a href="#mushaf" className="resume night press mt-4 flex items-center gap-4 rounded-3xl px-5 py-4"><BookOpenText className="size-7 text-gold" aria-hidden /><span className="flex-1"><span className="block text-muted-foreground">تابع القراءة</span><span className="block text-[1.2rem] font-semibold">{verseName(ls, lv)}</span></span><ChevronLeft className="size-6" aria-hidden /></a>}
    {k.length > 2 && <div className="hits mt-5" aria-live="polite">{hits.data && slow === k ? <><h2 className="mb-3 text-[1.2rem] font-semibold">{hits.data.rows.length ? `${hits.data.more ? 'أول ' : ''}${verses(hits.data.rows.length)} فيها هذا النص` : 'لا توجد آية فيها هذا النص'}</h2><Group>{hits.data.rows.map(r => <a key={`${r.s}:${r.v}`} className="hit row block px-4 py-3" href={`#a-${r.s}-${r.v}`}><span className="quran-face block text-[1.55rem] leading-[2.1]">{highlightParts(r.text, slow).map((pt, i) => pt.hit ? <mark key={i} className="hit-mark rounded-md px-0.5">{pt.text}</mark> : pt.text)}</span><span className="text-muted-foreground">{verseName(r.s, r.v)}</span></a>)}</Group></> : <p className="text-muted-foreground">يبحث في الآيات…</p>}</div>}
    {list.length > 0 && <Group className="mt-5"><ol className="suras">{list.map(({ n, i }) => <li key={i}><Row href={`#a-${i + 1}-1`} lead={<Medal n={i + 1} />} title={<span className="text-[1.12rem]">{n}</span>} value={verses(pack ? countIn(pack, i + 1) : COUNTS[i])} /></li>)}</ol></Group>}
  </Page>
}
/** رقم داخل نجمة ثمانية كعلامة الآية في المصاحف */
export const Medal = ({ n, done, partial }: { n: number; done?: boolean; partial?: boolean }) => <span className={cn('medal', done && 'done', done && partial && 'partial')}>{ar(n)}</span>

/* ---------- قارئ السورة ---------- */
const VerseCard = memo(function VerseCard({ words, s, v, marked, notes, arcsMode }: { words: Word[]; s: number; v: number; marked: boolean; notes: number; arcsMode: boolean }) {
  const [picked, setPicked] = useState(0)
  useEffect(() => { if (!arcsMode && picked) setPicked(0) }, [arcsMode, picked])
  const pickWord = (w: number): void => { if (w === picked) void openWord(s, v, w); else setPicked(w) }
  const summary = picked > 0 && words[picked - 1] ? irabWord(words[picked - 1], `${s}:${v}:${picked}`).filter(x => x.seg.pos !== 'DET').map(x => x.lines[0]?.text).filter(Boolean).join(' · ') : ''
  const pickedCase = picked > 0 && words[picked - 1] ? tint(words[picked - 1]) : ''
  return <section className="verse" id={`v${v}`}>
    {arcsMode ? <SyntaxVerse words={words} s={s} v={v} focus={picked} onWord={pickWord} /> : <Verse words={words} s={s} v={v} />}
    {arcsMode && picked > 0 && words[picked - 1] && <div className="swap mb-2 flex flex-col gap-2.5 rounded-2xl bg-secondary/80 px-3.5 py-2.5 text-[.95rem] ring-1 ring-border/70 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <span className="mt-2 size-2.5 shrink-0 rounded-full" style={{ background: pickedCase === 'h' ? 'var(--b)' : arcColor(pickedCase) }} aria-hidden />
        <p className="min-w-0 flex-1 leading-relaxed"><b className="quran-face me-1.5 font-normal text-[1.2rem]">{words[picked - 1].text}:</b>{summary}</p>
        <Button look="plain" size="icon" className="size-9! sm:order-last" icon={X} aria-label="إخفاء الروابط" onClick={() => setPicked(0)} />
      </div>
      <Button look="main" size="sm" className="w-full sm:w-auto" onClick={() => void openWord(s, v, picked)}>افتح التفاصيل</Button>
    </div>}
    <div className="mt-1.5 flex flex-wrap items-center gap-1"><span className="me-auto" aria-label={`آية ${v}`}><Medal n={v} /></span>
      <Listen iconOnly look="plain" size="icon" className="size-10! sm:size-11!" label="اسمع" icon={Play} id={`s${s}:${v}`} act={() => playFrom(s, v)} />
      <Button look="plain" size="icon" className="size-10! sm:size-11!" icon={Copy} aria-label="انسخ الآية" onClick={() => void copyText(`${words.map(w => w.text).join(' ')} (${verseName(s, v)})`, 'نُسخت الآية')} />
      <Button look="plain" size="icon" aria-label="علامة" aria-pressed={marked} className={cn('size-10! sm:size-11!', marked && 'text-gold! *:fill-current')} icon={Bookmark} onClick={() => void toggleMark(`${s}:${v}`, marked)} />
      <Button look="plain" size="icon" aria-label={notes ? `ملاحظات (${ar(notes)})` : 'ملاحظة'} className={cn('size-10! sm:size-11!', notes > 0 && 'text-gold!')} icon={StickyNote} onClick={() => noteFor(`${s}:${v}`)} />
      <Button size="sm" className="ms-0.5 px-3! text-[.9rem] whitespace-nowrap" onClick={() => void openVerse(s, v)}>إعراب الآية</Button></div><TafsirFold s={s} v={v} /></section>
})
function ReadProgress() {
  const [pct, setPct] = useState(0)
  useEffect(() => {
    const f = (): void => {
      const max = document.documentElement.scrollHeight - innerHeight
      setPct(max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0)
    }
    f()
    addEventListener('scroll', f, { passive: true })
    return () => removeEventListener('scroll', f)
  }, [])
  return <div className="read-progress" aria-hidden><span style={{ transform: `scaleX(${pct.toFixed(4)})` }} /></div>
}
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
  const { data: sura, error } = useSura(s), marks = useTable('marks'), notes = useTable('notes'), [colour, paint] = useSetting('colour', true), [arcs, setArcs] = useSetting('arcs', false), { reciter } = useStore(player)
  const [whole, fill] = useState(false), [now, setNow] = useState(at || 1), [caseFilter, setCaseFilter] = useState(''), box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useSetting('size', 1), [sizing, setSizing] = useState(false)
  const clampSize = (n: number): number => Math.round(Math.min(2, Math.max(0.8, n)) * 10) / 10
  const marked = new Set(marks.map(m => m.id)), noted = new Map<string, number>()
  for (const n of notes) noted.set(n.ref, (noted.get(n.ref) ?? 0) + 1)
  useEffect(() => { if (!colour && caseFilter) setCaseFilter('') }, [colour, caseFilter])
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
    <Button look="glass" size="icon" icon={Type} aria-label="حجم خط القرآن" aria-pressed={sizing} className={sizing ? 'text-gold!' : ''} onClick={() => setSizing(x => !x)} />
    <Button look="glass" size="sm" className="h-12" aria-label="اذهب إلى آية" onClick={() => showSheet('اذهب إلى آية', <JumpGrid s={s} at={now} />)}>آية {ar(now)}<ChevronDown className="size-4.5" aria-hidden /></Button></>}>
    <ReadProgress />
    {sizing && <SizeBar fixed size={size} setSize={setSize} onClose={() => setSizing(false)} />}
    <header className="night lines relative -mt-16 rounded-[2rem] px-5 pt-20 pb-6 text-center">
      <div className="mb-1 flex justify-center"><span className="glass rounded-full px-3.5 py-0.5 text-[.82rem] font-semibold text-gold">سورة رقم {ar(s)}</span></div>
      <h1 className="text-[2.35rem] leading-tight font-semibold">سورة {SURAS[s - 1]}</h1><p className="mt-1 text-muted-foreground">{verses(COUNTS[s - 1])}، اضغط أي كلمة لترى إعرابها</p>
      {s !== 1 && s !== 9 && <div className="basmala-orn"><p className="quran-face text-[1.95rem] leading-[1.9]">{BASMALA}</p></div>}
      <div className="mt-4 flex flex-wrap justify-center gap-2.5"><Listen look="main" label="اسمع السورة" icon={Play} id={`s${s}:1`} act={() => playFrom(s, 1)} /><Button look="glass" icon={Mic} aria-label="القارئ" onClick={pickReciter}><span className="max-w-[11rem] truncate">{reciter.name.split('،')[0]}</span></Button></div>
    </header>
    <Group className="mt-4"><Row icon={BookOpenText} title="صفحة المصحف" sub={`من الآية ${ar(now)}`} href={`#a-${s}-${now}`} /><IrabRow sura={sura} s={s} v={now} /><Row icon={Type} title="حجم خط القرآن" end={<div className="flex items-center gap-1.5" role="group" aria-label="تغيير حجم خط القرآن"><button type="button" aria-label="تصغير خط القرآن" disabled={size <= 0.8} onClick={() => setSize(clampSize(size - 0.1))} className="press grid size-9 place-items-center rounded-full bg-secondary disabled:opacity-40"><Minus className="size-4" aria-hidden /></button><span className="min-w-11 text-center text-[.92rem] font-semibold">{ar(Math.round(size * 100))}٪</span><button type="button" aria-label="تكبير خط القرآن" disabled={size >= 2} onClick={() => setSize(clampSize(size + 0.1))} className="press grid size-9 place-items-center rounded-full bg-secondary disabled:opacity-40"><Plus className="size-4" aria-hidden /></button></div>} /><Row icon={Palette} title="لوّن حالات الإعراب" end={<Switch label="لوّن حالات الإعراب" checked={colour} onChange={paint} />} /><Row icon={Link2} title="أظهر روابط الإعراب" sub="اضغط أي كلمة لرؤية ارتباطها داخل الآية" end={<Switch label="أظهر روابط الإعراب" checked={arcs} onChange={setArcs} />} /><SaveSura s={s} /></Group>
    {colour && <div className="mt-5 flex flex-wrap items-center justify-between gap-2 px-1"><Legend active={caseFilter} onPick={k => setCaseFilter(c => (c === k ? '' : k))} />{caseFilter && <button type="button" className="press rounded-full bg-secondary px-3 py-1 text-[.82rem] font-semibold text-foreground" onClick={() => setCaseFilter('')}>إظهار الكل</button>}</div>}
    <div ref={box} className={cn('reader card mt-4 rounded-[2rem] bg-card px-4', !colour && 'plainink', colour && caseFilter && `filter-${caseFilter}`)} data-s={s}>{sura?.slice(0, whole ? undefined : Math.max(at + 8, 16)).map((w, i) => <VerseCard key={i} words={w} s={s} v={i + 1} marked={marked.has(`${s}:${i + 1}`)} notes={noted.get(`${s}:${i + 1}`) ?? 0} arcsMode={arcs} />)}</div>
    <Heading className="sr-only">التنقل بين السور</Heading>
    <Group className="mt-5">{s < 114 && <Row icon={ListOrdered} title={`التالية: ${SURAS[s]}`} href={`#s-${s + 1}`} />}{s > 1 && <Row icon={ListOrdered} title={`السابقة: ${SURAS[s - 2]}`} href={`#s-${s - 1}`} />}</Group>
  </Page>
}
