// يحوّل وثائق مجمع الملك فهد للروايات إلى صفحات التطبيق. لا يغيّر حرفًا من نص أي رواية، ولا يشتق رواية من أخرى
/** سطر: ['h', السورة، العنوان] أو ['b', البسملة] أو ['t', [[سورة، آية، نص]…]] */
export function textPages(d) {
  let next = 0
  const pages = d.pages.map(p => ({ l: p.lines.map(l => (l.kind === 'surah' ? ['h', ++next, l.text] : l.kind === 'basmalah' && !l.ayahs.length ? ['b', l.text] : ['t', l.ayahs.map(([s, v, a, b]) => [s, v, l.text.slice(a, b).trim()])])) }))
  if (next !== 114 || pages.length !== 604) throw new Error(`صفحات ناقصة في وثيقة ${d.id}`)
  return pages
}
const words = t => t.split(/\s+/).filter(Boolean)
/** حروف الكلمة بلا شكل ولا ألف ولا همزة، للمقابلة بين الروايات فقط، لا للعرض */
const bones = w => w.replace(/[^\u0621-\u064A\u066E\u066F\u0671-\u06D3]/g, '').replace(/[\u0621-\u0627\u0649\u064A\u0648\u0671\u06CC\u0640]/g, '')
/** كلمات كل سورة مع رقم آيتها، بلا أرقام الآيات وعلاماتها */
function suraWords(pages) {
  const out = Array.from({ length: 114 }, () => [])
  for (const p of pages) for (const l of p.l) if (l[0] === 't') for (const [s, v, t] of l[1]) for (const w of words(t)) if (/[\u0621-\u064A\u0671]/.test(w)) out[s - 1].push([v, bones(w)])
  return out
}
/** يقابل كلمات السورة في الروايتين واحدة واحدة، فيعرف كل آية هنا أين تبدأ هناك. الفروق كلمات قليلة، فيكفي شريط ضيق حول القطر */
function align(a, b) {
  const B = 12, n = a.length, m = b.length, W = 2 * B + 1, cost = new Float64Array((n + 1) * W).fill(Infinity), from = new Uint8Array((n + 1) * W)
  const at = (i, j) => i * W + (j - i + B)
  for (let i = 0; i <= n; i++) for (let j = Math.max(0, i - B); j <= Math.min(m, i + B); j++) {
    if (!i && !j) { cost[at(0, 0)] = 0; continue }
    let c = Infinity, d = 0
    if (i && j) { const x = a[i - 1][1], y = b[j - 1][1]; c = cost[at(i - 1, j - 1)] + (x === y ? 0 : 0.7); d = 1 }
    if (i && j - i + 1 <= B) { const x = cost[at(i - 1, j)] + 1; if (x < c) { c = x; d = 2 } }
    if (j && i - j + 1 <= B) { const x = cost[at(i, j - 1)] + 1; if (x < c) { c = x; d = 3 } }
    cost[at(i, j)] = c; from[at(i, j)] = d
  }
  if (Math.abs(n - m) > B || cost[at(n, m)] === Infinity) throw new Error('فرق كلمات غير متوقع بين الروايتين')
  const ab = new Array(n), ba = new Array(m)
  for (let i = n, j = m; i || j;) { const d = from[at(i, j)]; if (d === 1) { ab[--i] = --j; ba[j] = i } else if (d === 2) ab[--i] = Math.min(j, m - 1); else ba[--j] = Math.min(i, n - 1) }
  return { ab, ba, cost: cost[at(n, m)] }
}
const starts = (x, y, map) => { const out = []; x.forEach(([v], i) => { if (out[v - 1] === undefined) out[v - 1] = y[map[i]][0] }); return out }
/** صفحات الرواية، ومعها لكل آية رقم الآية المقابلة في حفص (to) وبالعكس (from)، لأن عدّ الآيات يختلف */
export function riwayaPack(d, hafs) {
  const pages = textPages(d), mine = suraWords(pages), his = suraWords(textPages(hafs)), to = [], from = []; let worst = 0
  mine.forEach((a, i) => {
    const b = his[i], r = align(a, b); worst = Math.max(worst, r.cost / a.length)
    to.push(starts(a, b, r.ab)); from.push(starts(b, a, r.ba))
    for (const list of [to[i], from[i]]) for (let k = 0; k < list.length; k++) if (!list[k] || (k && list[k] < list[k - 1])) throw new Error(`مقابلة آيات غير سليمة في السورة ${i + 1}`)
    if (to[i].length !== d.surahs[i].ayahCount) throw new Error(`عدد آيات السورة ${i + 1} لا يطابق الوثيقة`)
  })
  return { pages, to, from, worst }
}
/** قنبل منشور من المجمع آيةً آية، مع صفحة كل آية وأول سطر لها وآخره. مواضعها كلها هي مواضع مصحف البزي نفسه، فنأخذ منه أين ينتهي السطر داخل الآية، والنص من قنبل وحده */
export function qunbulDoc(rows, bazzi) {
  const text = new Map(rows.map(r => [`${r.sura_no}:${r.aya_no}`, words(r.aya_text.replace(/\u00a0/g, ' '))])), place = new Map(), used = new Map(), size = new Map()
  bazzi.pages.forEach(p => p.lines.forEach((l, i) => l.ayahs.forEach(([s, v, a, b]) => { const k = `${s}:${v}`, x = place.get(k) ?? [p.page, i + 1, 0, 0]; x[2] = p.page; x[3] = i + 1; place.set(k, x); size.set(k, (size.get(k) ?? 0) + words(l.text.slice(a, b)).length) })))
  for (const r of rows) { const n = String(r.page).match(/\d+/g).map(Number), p = place.get(`${r.sura_no}:${r.aya_no}`); if (!p || p.join() !== [n[0], r.line_start, n.at(-1), r.line_end].join()) throw new Error(`موضع ${r.sura_no}:${r.aya_no} في قنبل يختلف عن البزي`) }
  if (rows.length !== size.size) throw new Error('عدد آيات قنبل')
  const bas = text.get('1:1').slice(0, -1).join(' '); let off = 0
  const pages = bazzi.pages.map(p => ({ ...p, lines: p.lines.map(l => {
    if (l.kind === 'basmalah' && !l.ayahs.length) return { ...l, text: bas }
    if (!l.ayahs.length) return l
    let t = ''; const ayahs = l.ayahs.map(([s, v, a, b]) => {
      const k = `${s}:${v}`, all = text.get(k), n = used.get(k) ?? 0, here = words(l.text.slice(a, b)).length; let end = n + here
      if (all.length !== size.get(k)) { off++; if (n + here >= size.get(k)) end = all.length }
      used.set(k, end); if (t) t += ' '; const x = t.length; t += all.slice(n, end).join(' '); return [s, v, x, t.length]
    })
    return { ...l, text: t, ayahs }
  }) }))
  for (const [k, w] of text) if (used.get(k) !== w.length) throw new Error(`كلمات ناقصة ${k}`)
  return { ...bazzi, id: 'qunbul', pages, off }
}
