import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { decode, COUNTS } from '../src/data.ts'
import { irab, irabWord, roleCase, roleText, tint, morph, fixed, verseArcs } from '../src/irab.ts'
import { item, check, mark, choices } from '../src/exam.ts'
import { build, roleName, strip, fromLesson, JUZ_BOUNDS, pickInScope } from '../src/quiz.ts'
import { findRef, normRoot, formatRoot, highlightParts } from '../src/search.ts'
import { count, parseHash } from '../src/ui.ts'
import { findCutTrack, RECITERS, verseTracks, wordTracks, wordAt } from '../src/audio.ts'
import { mergeFlow } from '../src/pages.ts'
import { openDb, put, all, del, exportAll, importAll, grade, dropReviewPrefix, reviewStats } from '../src/db.ts'

const IRAB_PACKED = JSON.parse(readFileSync(new URL('../public/irab.json', import.meta.url), 'utf8'))
const sura = n => decode(IRAB_PACKED[n - 1])

test('ui: count Arabic pluralization and safe parseHash', () => {
  assert.equal(count(1, 'آية واحدة', 'آيتان', 'آيات', 'آية'), 'آية واحدة')
  assert.equal(count(2, 'آية واحدة', 'آيتان', 'آيات', 'آية'), 'آيتان')
  assert.equal(count(5, 'آية واحدة', 'آيتان', 'آيات', 'آية'), '٥ آيات')
  assert.equal(count(15, 'آية واحدة', 'آيتان', 'آيات', 'آية'), '١٥ آية')
  assert.equal(count(103, 'آية واحدة', 'آيتان', 'آيات', 'آية'), '١٠٣ آيات')
  assert.equal(parseHash(''), 'home')
  assert.equal(parseHash('#s-2-255'), 's-2-255')
  assert.equal(parseHash('#%E0%A4%A'), '%E0%A4%A')
  assert.equal(parseHash('#%D8%A7'), 'ا')
})

test('irab: core rules, fixed overrides, morph, tint, and Line.ref metadata', () => {
  const s1 = sura(1)
  // 1:2:1 الحمد — مبتدأ مرفوع
  const hamd = s1[1][0]
  const lines = irabWord(hamd, '1:2:1').flatMap(x => x.lines)
  assert.match(lines.map(l => l.text).join(' '), /مبتدأ، مرفوع وعلامة رفعه الضمة الظاهرة/)
  assert.equal(tint(hamd), 'r')
  // 1:2:3 رب — نعت/بدل مرتبط بـ لله (ref موجود في نفس الآية)
  const rabbLines = irabWord(s1[1][2], '1:2:3').flatMap(x => x.lines)
  const refLine = rabbLines.find(l => l.ref)
  assert.ok(refLine)
  assert.match(refLine.ref, /^\d+:\d+$/)
  assert.ok(refLine.refText)
  // roleCase
  assert.equal(roleCase('فاعل'), 'r')
  assert.equal(roleCase('مفعول به'), 'n')
  assert.equal(roleCase('مضاف إليه'), 'j')
  assert.equal(roleCase('اسم إن'), 'n')
  assert.equal(roleCase('خبر إن'), 'r')
  assert.equal(roleCase('اسم كان'), 'r')
  assert.equal(roleCase('خبر كان'), 'n')
  // FIXES for 35:28:9:0 (يخشى)
  const s35 = sura(35)
  const yakhsha = s35[27][8].segs[0]
  assert.equal(fixed(yakhsha, '35:28:9:0').mood, '')
  assert.equal(fixed(yakhsha, '35:28:9:0').sign, 'rmq')
  assert.match(irab(yakhsha, '35:28:9:0')[0].text, /مصحّح/)
  // morph
  assert.match(morph({ ...hamd.segs[1], root: 'حمد', deriv: '', pgn: '3MS' }), /الجذر: ح م د/)
  assert.match(roleText('مجرور', { ...hamd.segs[0], ref: '1:1', refText: 'بِ' }), /اسم مجرور بـ«بِ»/)
})

test('exam: all 6 particle jobs, check(), mark(), and particle choices', () => {
  const foundJobs = new Set()
  for (const n of [1, 2, 108, 109, 111, 112]) {
    const sr = sura(n)
    for (let vi = 0; vi < sr.length; vi++) {
      for (let wi = 0; wi < sr[vi].length; wi++) {
        const segs = sr[vi][wi].segs
        for (let si = 0; si < segs.length; si++) {
          const x = item(sr, n, vi + 1, wi + 1, si)
          if (x && x.parts[0].right === 'حرف') foundJobs.add(x.parts[1].right)
        }
      }
    }
  }
  for (const job of choices('job', { type: 'حرف' })) {
    assert.ok(foundJobs.has(job), `missing particle job: ${job} (found: ${[...foundJobs].join(', ')})`)
  }
  // Check right/near/wrong scoring (1:2:1 has elided khabar so use 1:1:1 اسم مجرور)
  const sample = sura(1)
  const x = item(sample, 1, 1, 1, 1)
  assert.ok(x)
  const allRight = check(x, { type: 'اسم', role: 'اسم مجرور', state: 'مجرور', sign: 'الكسرة الظاهرة' })
  assert.equal(mark(allRight), 10)
  const oneWrong = check(x, { type: 'اسم', role: 'فاعل', state: 'مجرور', sign: 'الكسرة الظاهرة' })
  assert.equal(mark(oneWrong), 7.5)
  assert.equal(mark([{ slot: 'type', right: 'اسم', why: '', lesson: '', mine: 'اسم', verdict: 'right' }, { slot: 'role', right: 'نعت', why: '', lesson: '', mine: 'بدل', verdict: 'near' }]), 10)
  assert.ok(mark(Array.from({ length: 20 }, (_, i) => ({ slot: 'type', right: 'اسم', why: '', lesson: '', mine: i === 0 ? 'فعل' : 'اسم', verdict: i === 0 ? 'wrong' : 'right' }))) <= 9.5)
})

test('quiz: build(), roleName(), strip(), fromLesson(), JUZ_BOUNDS', () => {
  const s1 = sura(1)
  assert.equal(strip('ٱلۡحَمۡدُۖ'), 'ٱلۡحَمۡدُ')
  assert.equal(roleName(s1[1][0].segs[1]), 'مبتدأ')
  assert.ok(build('kind', s1, 1, 2, 1, 1))
  assert.ok(build('role', s1, 1, 2, 1, 1))
  assert.ok(build('sign', s1, 1, 2, 1, 1))
  assert.ok(build('order', s1, 1, 2, 1, 1))
  assert.ok(fromLesson('fail').length >= 3)
  assert.equal(JUZ_BOUNDS.length, 30)
  for (let i = 0; i < 30; i++) {
    const [ss, sv, es, ev] = JUZ_BOUNDS[i]
    assert.ok(ss >= 1 && ss <= 114 && es >= ss && es <= 114)
    assert.ok(sv >= 1 && sv <= COUNTS[ss - 1])
    assert.ok(ev >= 1 && ev <= COUNTS[es - 1])
    const [ps, pv] = pickInScope(0, { mode: 'juz', juz: i + 1 })
    assert.ok(ps >= ss && ps <= es)
    if (ps === ss) assert.ok(pv >= sv)
    if (ps === es) assert.ok(pv <= ev)
  }
  const pages = JSON.parse(gunzipSync(Buffer.from(JSON.parse(readFileSync(new URL('../public/pages.json', import.meta.url), 'utf8')), 'base64')))
  const firstPage = new Map()
  pages.forEach((p, i) => p.l.forEach(l => { if (l[0] === 't') for (const [s, v] of l[1]) { const k = `${s}:${v}`; if (!firstPage.has(k)) firstPage.set(k, i + 1) } }))
  const JUZ = Array.from({ length: 30 }, (_, i) => (i ? i * 20 + 2 - (i === 6 || i === 10 ? 1 : 0) : 1))
  JUZ_BOUNDS.forEach(([ss, sv], i) => assert.equal(firstPage.get(`${ss}:${sv}`), JUZ[i], `juz ${i + 1}`))
})

test('search: findRef, normRoot, formatRoot, highlightParts', () => {
  assert.deepEqual(findRef('2:255'), { to: 'a-2-255', label: 'سورة البقرة، الآية ٢٥٥' })
  assert.deepEqual(findRef('جزء 30'), { to: 'page-582', label: 'الجزء ٣٠' })
  assert.equal(findRef('2:287'), null)
  assert.equal(normRoot('جذر اكل'), 'أكل')
  assert.equal(normRoot('رحم'), 'رحم')
  assert.equal(formatRoot('كتب'), 'ك ت ب')
  assert.equal(formatRoot('هات'), 'ه ا ت')
  const parts = highlightParts('بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِيمِ', 'الله الرحمن')
  assert.ok(parts.some(p => p.hit && /ٱللَّهِ/.test(p.text)))
  assert.ok(parts.some(p => !p.hit && /بِسۡمِ/.test(p.text)))
  assert.equal(parts.map(p => p.text).join(''), 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِيمِ')
})

test('audio: verseTracks, wordTracks, wordAt, findCutTrack overshoot recovery', () => {
  const r = { id: 6, name: 'H', base: 'https://x/' }
  assert.equal(verseTracks(r, 112, 1, 4).length, 5)
  assert.equal(verseTracks(r, 1, 1, 7).length, 7)
  assert.equal(verseTracks(r, 9, 1, 5).length, 5)
  assert.equal(wordTracks(1, 1, 4).at(-1).url, 'https://audio.qurancdn.com/wbw/001_001_004.mp3')
  assert.deepEqual(wordAt([[1, 2, 100, 500], [3, 3, 500, 900]], 600), [3, 3])
  assert.equal(wordAt([[1, 2, 100, 500]], 900), null)
  const cuts = [[0, 2000], [2000, 4500], [4500, 9000], [9000, Infinity]]
  assert.equal(findCutTrack(cuts, 100), 0)
  assert.equal(findCutTrack(cuts, 7500), 2)
  assert.equal(findCutTrack(cuts, 20000), 3)
  assert.equal(findCutTrack(cuts, -10), -1)
  const wadee = RECITERS.find(x => x.id === 1002)
  assert.deepEqual(wadee, { id: 1002, name: 'وديع اليمني', base: 'https://cdn.mp3quran.net/audio/wadee-yamani/r1/', plain: true, read: 219 })
})

test('db: exportAll, importAll validation, grade, dropReviewPrefix, reviewStats', async () => {
  globalThis.indexedDB = new IDBFactory()
  globalThis.IDBKeyRange = IDBKeyRange
  await openDb()
  await put('notes', { id: 'n1', ref: '1:1', text: 'اختبار', at: 1 })
  await grade('mine:ex1:0', false, 1000)
  await grade('mine:ex1:1', false, 1000)
  await grade('mine:ex2:0', false, 1000)
  await grade('mine:ex2:0', true, 1000)
  const stats = await reviewStats(1000)
  assert.equal(stats.total, 3)
  assert.equal(stats.due, 2)
  assert.equal(stats.boxes[0], 2)
  assert.equal(stats.boxes[1], 1)
  assert.equal(await dropReviewPrefix('mine:ex1:'), 2)
  assert.equal((await all('review')).length, 1)
  const dump = JSON.stringify(await exportAll())
  await del('notes', 'n1')
  await assert.rejects(() => importAll('not json'))
  await assert.rejects(() => importAll('{"app":"other","version":1,"data":{}}'))
  await assert.rejects(() => importAll('{"app":"irab","version":1,"data":{"notes":[{"id":"bad"}]}}'))
  assert.ok((await importAll(dump)) >= 2)
  assert.equal((await all('notes')).length, 1)
})

test('irab: verseArcs extracts intra-verse links, deduplicates, normalizes labels, and filters by focus', () => {
  const s1 = sura(1)
  const v2All = verseArcs(s1[1], 1, 2)
  assert.deepEqual(v2All, [
    { from: 3, to: 2, label: 'بدل', kind: 'j' },
    { from: 4, to: 3, label: 'مضاف إليه', kind: 'j' },
  ])
  // focus on word 3 (رَبِّ) includes both outgoing (3->2) and incoming (4->3)
  assert.equal(verseArcs(s1[1], 1, 2, 3).length, 2)
  assert.deepEqual(verseArcs(s1[1], 1, 2, 1), [])
  // 1:7 exercises FIXES['1:7:3:0'] (صلة) and unique from->to pairs
  const v7 = verseArcs(s1[6], 1, 7)
  assert.ok(v7.some(a => a.from === 3 && a.to === 2 && a.label === 'صلة'))
  assert.equal(new Set(v7.map(a => `${a.from}->${a.to}`)).size, v7.length)
  // label mapping and cross-verse / duplicate filtering
  const baseSeg = { ...s1[1][0].segs[1] }
  const synth = [
    { text: 'أ', segs: [{ ...baseSeg, rel: 'صفة', ref: '2:2' }, { ...baseSeg, rel: 'بيان', ref: '2:2' }, { ...baseSeg, rel: 'مفعول به', ref: '1:1' }, { ...baseSeg, rel: 'صفة', ref: '2:1' }] },
    { text: 'ب', segs: [{ ...baseSeg, rel: 'المفعول لأجله', ref: '2:1' }] },
    { text: 'ج', segs: [{ ...baseSeg, rel: 'مجرور', ref: '2:1' }] },
  ]
  const sa = verseArcs(synth, 1, 2)
  assert.equal(sa.length, 3)
  assert.equal(sa[0].label, 'نعت')
  assert.equal(sa[1].label, 'مفعول لأجله')
  assert.equal(sa[2].label, 'مجرور')
  assert.deepEqual(verseArcs(synth, 1, 2, 3), [{ from: 3, to: 1, label: 'مجرور', kind: synth[2].segs[0].kase || 'h' }])
})

test('pages: mergeFlow trims headers and merges consecutive same-verse runs', () => {
  const blocks = mergeFlow([
    ['h', 1, '\t\tسُورَةُ الفَاتِحَةِ '],
    ['b', ' بِسْمِ اللَّهِ '],
    ['t', [[1, 1, 'قُلۡ'], [1, 2, 'ٱللَّهُ']]],
    ['t', [[1, 2, 'ٱلصَّمَدُ'], [1, 3, 'لَمۡ يَلِدۡ']]],
    ['h', 2, 'سُورَةُ الإِخۡلَاصِ'],
    ['t', [[2, 1, 'أَحَدٌ']]],
  ])
  assert.deepEqual(blocks, [
    { kind: 'h', s: 1, text: 'سُورَةُ الفَاتِحَةِ' },
    { kind: 'b', text: 'بِسْمِ اللَّهِ' },
    { kind: 'p', runs: [[1, 1, 'قُلۡ'], [1, 2, 'ٱللَّهُ ٱلصَّمَدُ'], [1, 3, 'لَمۡ يَلِدۡ']] },
    { kind: 'h', s: 2, text: 'سُورَةُ الإِخۡلَاصِ' },
    { kind: 'p', runs: [[2, 1, 'أَحَدٌ']] },
  ])
})


