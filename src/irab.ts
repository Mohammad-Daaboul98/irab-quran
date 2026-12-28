import type { Seg, Word } from './data.ts'
import { plain } from './data.ts'
/** يحوّل رموز المصدر إلى جملة إعراب عربية بقواعد ثابتة. ما لا يذكره المصدر يظهر كنقص ولا يُخمَّن. */
const CASE = { r: 'مرفوع', n: 'منصوب', j: 'مجرور' } as const
const SIGN_OF = { r: 'رفعه', n: 'نصبه', j: 'جره' } as const
const MAHAL = { r: 'رفع', n: 'نصب', j: 'جر' } as const
const SIGNS: Record<string, string> = {
  rd: 'الضمة الظاهرة', nf: 'الفتحة الظاهرة', jk: 'الكسرة الظاهرة', nk: 'الكسرة نيابة عن الفتحة لأنه جمع مؤنث سالم', jf: 'الفتحة نيابة عن الكسرة لأنه ممنوع من الصرف',
  ralif: 'الألف لأنه مثنى أو ملحق به', nya2: 'الياء لأنه مثنى أو ملحق به', jya2: 'الياء لأنه مثنى أو ملحق به',
  rwaw: 'الواو لأنه جمع مذكر سالم أو ملحق به', nya: 'الياء لأنه جمع مذكر سالم أو ملحق به', jya: 'الياء لأنه جمع مذكر سالم أو ملحق به',
  r5: 'الواو لأنه من الأسماء الخمسة', n5: 'الألف لأنه من الأسماء الخمسة', j5: 'الياء لأنه من الأسماء الخمسة',
  rmq: 'الضمة المقدرة على الألف للتعذر', nmq: 'الفتحة المقدرة على الألف للتعذر', jmq: 'الكسرة المقدرة على الألف للتعذر', rmn: 'الضمة المقدرة على الياء للثقل', jmn: 'الكسرة المقدرة على الياء للثقل', cya: 'الحركة المقدرة على ما قبل ياء المتكلم',
}
const VSIGN: Record<string, string> = {
  pd: 'مبني على الضم لاتصاله بواو الجماعة', pf: 'مبني على الفتح الظاهر', pf0: 'مبني على الفتح، والتاء للتأنيث', pfm: 'مبني على الفتح المقدر على الألف', ps: 'مبني على السكون لاتصاله بضمير رفع متحرك',
  inis: 'مبني على السكون لاتصاله بنون النسوة', iemph: 'مبني على الفتح لاتصاله بنون التوكيد', rd: 'مرفوع وعلامة رفعه الضمة الظاهرة', rmq: 'مرفوع وعلامة رفعه الضمة المقدرة على الألف للتعذر', rth: 'مرفوع وعلامة رفعه الضمة المقدرة للثقل',
  nf: 'منصوب وعلامة نصبه الفتحة الظاهرة', nmq: 'منصوب وعلامة نصبه الفتحة المقدرة', zs: 'مجزوم وعلامة جزمه السكون', zi: 'مجزوم وعلامة جزمه السكون، وحُرّك بالكسر لالتقاء الساكنين', zsh: 'مجزوم وعلامة جزمه السكون المقدر، وحُرّك بالفتح للتضعيف', zh: 'مجزوم وعلامة جزمه حذف حرف العلة',
  '5r': 'مرفوع وعلامة رفعه ثبوت النون لأنه من الأفعال الخمسة', '5n': 'منصوب وعلامة نصبه حذف النون لأنه من الأفعال الخمسة', '5z': 'مجزوم وعلامة جزمه حذف النون لأنه من الأفعال الخمسة',
  ms: 'مبني على السكون', mi: 'مبني على السكون، وحُرّك بالكسر لالتقاء الساكنين', mill: 'مبني على حذف حرف العلة', mh: 'مبني على حذف النون', inis2: 'مبني على السكون لاتصاله بنون النسوة',
}
const PARTICLE: Record<string, string> = {
  CONJ: 'حرف عطف', REM: 'حرف استئناف', NEG: 'حرف نفي', EMPH: 'حرف توكيد', SUB: 'حرف مصدري', RES: 'أداة حصر', CERT: 'حرف تحقيق', VOC: 'حرف نداء', RSLT: 'حرف واقع في جواب الشرط', PRO: 'حرف نهي وجزم', PRP: 'حرف تعليل', CIRC: 'واو الحال', SUP: 'حرف زائد', PREV: '«ما» الكافة',
  FUT: 'حرف استقبال', RET: 'حرف إضراب', EXP: 'أداة استثناء', CAUS: 'فاء السببية', IMPV: 'لام الأمر، حرف جزم', EXL: 'حرف تفصيل', AMD: 'حرف استدراك', INT: 'حرف تفسير', ANS: 'حرف جواب', EXH: 'حرف تحضيض', SUR: 'حرف فجاءة', AVR: 'حرف ردع وزجر', INL: 'حروف مقطعة في أول السورة، الله أعلم بمرادها', EQ: 'همزة التسوية', COM: 'واو المعية', INC: 'حرف ابتداء أو استفتاح', DET: '«أل» التعريف', P: 'حرف جر',
}
export const POS_AR: Record<string, string> = { N: 'اسم', PN: 'اسم علم', ADJ: 'صفة', IMPN: 'اسم فعل أمر', PRON: 'ضمير', DEM: 'اسم إشارة', REL: 'اسم موصول', T: 'ظرف زمان', LOC: 'ظرف مكان', V: 'فعل', COND: 'أداة شرط', INTG: 'أداة استفهام', ...PARTICLE }
/** الحالة التي يقتضيها الموقع */
export function roleCase(rel: string): '' | 'r' | 'n' | 'j' {
  if (/^(فاعل|نائب فاعل|خبر|مبتدأ)$/.test(rel)) return 'r'
  const m = /^(اسم|خبر) (.+)$/.exec(rel)
  if (m) { const inna = /^(إن|أن|كأن|لكن|ليت|لعل|لا)$/.test(m[2]); return (m[1] === 'اسم') === inna ? 'n' : 'r' }
  if (/^(مفعول به|حال|تمييز|مفعول مطلق|المفعول لأجله|مستثنى)$/.test(rel)) return 'n'
  if (/^(مضاف إليه|مجرور)$/.test(rel)) return 'j'
  if (rel === 'منادى') return 'n'
  return ''
}
const LINK: Record<string, string> = { 'صفة': 'نعت لـ', 'بدل': 'بدل من', 'معطوف': 'معطوف على', 'توكيد': 'توكيد لـ', 'بيان': 'عطف بيان على', 'خبر': 'خبر المبتدأ', 'مجرور': 'اسم مجرور بـ', 'المفعول لأجله': 'مفعول لأجله، وعامله', 'مضاف إليه': 'مضاف إليه بعد', 'حال': 'حال مرتبطة بـ', 'مفعول به': 'مفعول به لـ', 'مفعول مطلق': 'مفعول مطلق لـ', 'تمييز': 'تمييز لـ', 'متعلق': 'متعلق بـ', 'مركب': 'جزء من عدد مركب مع', 'مستثنى': 'مستثنى بعد' }
const NOMINAL_REL = /^(فاعل|نائب فاعل|خبر|مفعول به|حال|تمييز|مفعول مطلق|المفعول لأجله|مضاف إليه|مجرور|صفة|بدل|معطوف|توكيد|صلة|جواب الشرط|جواب أمر|جواب|مستثنى|بيان|تفسير|(اسم|خبر) .+)$/
const TREL = /^(متعلق|مضاف إليه|مجرور|معطوف|بدل|خبر.*|مفعول به|صفة|حال|اسم .+|نائب فاعل|فاعل|توكيد)$/
const q = (s: Seg): string => (s.refText ? `«${s.refText}»` : s.ref === '-' ? 'محذوف' : '')
export function roleText(rel: string, s: Seg): string {
  const to = q(s)
  if (!to) return rel
  if (rel === 'فاعل' || rel === 'نائب فاعل') return `${rel}، وعامله ${to}`
  if (rel === 'مجرور') return to === 'محذوف' ? 'اسم مجرور' : `اسم مجرور بـ${to}`
  if (rel === 'خبر' && to === 'محذوف') return 'خبر لمبتدأ محذوف'
  if (rel === 'اسم لا') return 'اسم لا النافية للجنس'
  const l = LINK[rel]
  if (l) { const b = to === 'محذوف' && l.endsWith('ـ') ? l.slice(0, -1) + 'محذوف' : l.endsWith('ـ') ? l + to : `${l} ${to}`; return b }
  if (/^(اسم|خبر) /.test(rel)) return rel
  return `${rel} (${to})`
}
export interface Line { text: string; kind: 'main' | 'clause' | 'gap' | 'warn' | 'fix'; ref?: string; refText?: string }
const inMahal = (rel: string, s: Seg): string => { if (rel === 'مجرور') return `في محل جر بـ${q(s)}`; const c = roleCase(rel); return c ? `في محل ${MAHAL[c]} ${roleText(rel, s)}` : roleText(rel, s) }
function clause(kind: string, s: Seg): string {
  const r = s.rel, to = q(s)
  if (r === 'صلة') return `${kind} صلة الموصول${to ? ' ' + to : ''}، لا محل لها من الإعراب`
  if (r === 'جواب الشرط' || r === 'جواب أمر' || r === 'جواب') return `${kind} ${r === 'جواب' ? 'جواب' : r}${to ? ` المرتبط بـ${to}` : ''}`
  if (r === 'معطوف') return `${kind} معطوفة على ما فيه ${to}`
  if (r === 'خبر') return `${kind} في محل رفع خبر المبتدأ ${to}`
  if (r === 'حال') return `${kind} في محل نصب حال`
  if (r === 'صفة') return `${kind} نعت لـ${to}، في محل إعراب منعوتها`
  if (r === 'بدل' || r === 'توكيد' || r === 'بيان') return `${kind} ${roleText(r, s)}`
  if (r === 'تفسير') return `${kind} تفسيرية`
  if (r === 'مفعول به') return `${kind} في محل نصب مفعول به لـ${to}`
  return `${kind} ${inMahal(r, s)}`
}
const COND_HARF = /^(إِن|لَو|لَوْلَا|إِمَّا|أَمَّا|لَّو)/
/** يطبّق التصحيح اليدوي، ويوحّد تسمية خبر «إن» حين يكتبه المصدر خبرًا فقط */
export function fixed(s: Seg, fixKey?: string): Seg {
  const fix = fixKey ? FIXES[fixKey] : undefined
  if (fix) return { ...s, ...fix.set }
  return s.rel === 'خبر' && s.refText && plain(s.refText) === 'ان' ? { ...s, rel: 'خبر إن' } : s
}
export function irab(s: Seg, fixKey?: string, prev?: Seg): Line[] {
  const out: Line[] = []
  const fix = fixKey ? FIXES[fixKey] : undefined
  if (fix) out.push({ text: fix.note, kind: 'fix' })
  s = fixed(s, fixKey)
  const canRef = /^\d+:\d+$/.test(s.ref) && !!s.refText
  const add = (text: string, kind: Line['kind'] = 'main'): void => {
    out.push(canRef && text.includes(`«${s.refText}»`) ? { text, kind, ref: s.ref, refText: s.refText } : { text, kind })
  }
  const gap = (): void => add('المصدر لم يحدد موقع هذه الكلمة من الإعراب', 'gap')
  switch (s.pos) {
    case 'V': {
      const t = { p: 'فعل ماضٍ', i: 'فعل مضارع', m: 'فعل أمر', '': 'فعل' }[s.tense]
      const naqis = s.group === 'SP:kaAn' ? ' ناقص' : s.group === 'SP:kaAd' ? ' من أفعال المقاربة' : ''
      const mood = s.tense === 'i' ? ({ '': 'مرفوع', n: 'منصوب', z: 'مجزوم' } as const)[s.mood] : s.tense === 'p' ? 'مبني' : ''
      add(`${t}${naqis}${s.pass ? ' مبني للمجهول' : ''}${s.pass ? '،' : ''} ${VSIGN[s.sign] ?? mood}`.trim())
      if (!s.sign) add('علامة الإعراب أو البناء غير مؤكدة هنا', 'gap')
      for (const [r, w] of s.elided) if (w && w !== '*') add(`${r === 'فاعل' ? 'والفاعل' : r === 'نائب فاعل' ? 'ونائب الفاعل' : 'و' + r} ضمير مستتر تقديره «${w}»`)
      if (s.rel === 'مجرور') add(`والمصدر المؤول في محل جر بـ${q(s)}`, 'clause')
      else if (s.rel === 'شرط') add(`وهو فعل الشرط بعد ${q(s)}`, 'clause')
      else if (NOMINAL_REL.test(s.rel)) add(clause('والجملة الفعلية', s), 'clause')
      break
    }
    case 'N': case 'PN': case 'ADJ': case 'IMPN': {
      const role = s.khabar ? 'مبتدأ' : s.rel ? roleText(s.rel, s) : ''
      const cs0 = s.kase ? ` ${CASE[s.kase]}` : ''
      const munada = s.rel === 'منادى' && s.kase === 'r', la = s.rel === 'اسم لا' && s.sign === 'nf'
      const cs = munada || la ? '' : cs0
      const dz = /dz$/.test(s.sign)
      const sg = munada ? ' مبني على ما يُرفع به في محل نصب' : la ? ' مبني على الفتح في محل نصب' : !s.kase ? '' : dz ? `، مبني على الضم في محل ${MAHAL[s.kase]}` : SIGNS[s.sign] ? ` وعلامة ${SIGN_OF[s.kase]} ${SIGNS[s.sign]}` : ''
      if (role) add(role.startsWith('اسم مجرور') ? `${role}${sg}` : `${role}،${dz ? sg.slice(1) : cs + sg}`.replace('، وعلامة', ' وعلامة'))
      else { add(`${POS_AR[s.pos]}${cs}${sg}`); gap() }
      if (s.khabar === 'x') add('وخبره محذوف')
      if (s.khabar && s.rel) add(clause('والجملة الاسمية', s), 'clause')
      if (s.warn) add('الحالة في المصدر لا تطابق الموقع المذكور، فراجع كتاب إعراب', 'warn')
      else if (s.kase && !s.sign) add('علامة الإعراب غير مؤكدة هنا', 'gap')
      break
    }
    case 'T': case 'LOC': {
      if (s.kase === 'j') add(`${s.rel ? roleText(s.rel, s) : 'اسم مجرور'}${SIGNS[s.sign] ? ` وعلامة جره ${SIGNS[s.sign]}` : ''}`)
      else if (s.kase) add(`${POS_AR[s.pos]} ${CASE[s.kase]}${SIGNS[s.sign] ? ` وعلامة ${SIGN_OF[s.kase]} ${SIGNS[s.sign]}` : ''}${s.rel ? `، ${roleText(s.rel, s)}` : ''}`)
      else add(`${POS_AR[s.pos]} مبني${TREL.test(s.rel) ? `، ${NOMINAL_REL.test(s.rel) ? inMahal(s.rel, s) : roleText(s.rel, s)}` : ''}`)
      if (!TREL.test(s.rel)) gap()
      break
    }
    case 'PRON': {
      const kind = s.affix === 'PRON' || (prev && /^(P|N|V|ACC|T|LOC|ADJ|COND|EXP)$/.test(prev.pos)) ? 'ضمير متصل' : 'ضمير منفصل'
      if (s.khabar) { add(`${kind} مبني في محل رفع مبتدأ`); if (s.khabar === 'x') add('وخبره محذوف'); if (s.rel) add(clause('والجملة الاسمية', s), 'clause') }
      else if (s.rel) add(`${kind} مبني، ${inMahal(s.rel, s)}`)
      else { add(`${kind} مبني`); gap() }
      break
    }
    case 'DEM': case 'REL': case 'COND': case 'INTG': {
      const harf = (s.pos === 'COND' && COND_HARF.test(s.lemma)) || (s.pos === 'INTG' && /^(أَ|هَلْ?|)$/.test(s.lemma || (s.t.length < 3 ? '' : 'x')))
      if (harf) { add(`${s.pos === 'COND' ? 'حرف شرط' : 'حرف استفهام'}، لا محل له من الإعراب`); if (NOMINAL_REL.test(s.rel)) add(clause('والجملة بعده', s), 'clause'); break }
      const name = s.pos === 'COND' ? 'اسم شرط' : s.pos === 'INTG' ? 'اسم استفهام' : POS_AR[s.pos]
      const cs = s.kase ? ` ${CASE[s.kase]}${SIGNS[s.sign] ? ` وعلامة ${SIGN_OF[s.kase]} ${SIGNS[s.sign]}` : ''}` : ''
      if (s.khabar) { add(`${name}${cs || ' في محل رفع'}${cs ? '،' : ''} مبتدأ`); if (s.khabar === 'x') add('وخبره محذوف'); if (s.rel && NOMINAL_REL.test(s.rel)) add(clause('والجملة الاسمية', s), 'clause') }
      else if (s.rel && NOMINAL_REL.test(s.rel)) add(`${name}${cs}، ${inMahal(s.rel, s)}`)
      else { add(`${name}${cs}`); gap() }
      break
    }
    case 'P': {
      add('حرف جر، لا محل له من الإعراب')
      if (s.rel === 'متعلق' || (!NOMINAL_REL.test(s.rel) && s.rel)) add(`والجار والمجرور متعلقان ${q(s) && q(s) !== 'محذوف' ? 'بـ' + q(s) : 'بمحذوف'}`, 'clause')
      else if (s.rel === 'معطوف') add(`والجار والمجرور معطوفان على ${q(s)}`, 'clause')
      else if (s.rel) add(`والجار والمجرور ${inMahal(s.rel, s)}`, 'clause')
      else gap()
      break
    }
    case 'ACC': {
      add(`${s.group === 'SP:<in~' ? 'حرف مشبّه بالفعل، ينصب الاسم ويرفع الخبر' : 'حرف نصب'}، لا محل له من الإعراب`)
      if (NOMINAL_REL.test(s.rel)) add(/^أ/.test(s.lemma) ? `والمصدر المؤول ${inMahal(s.rel, s)}` : clause('والجملة من الحرف واسمه وخبره', s), 'clause')
      break
    }
    case 'DET': add('«أل» التعريف'); break
    default: {
      const base = PARTICLE[s.pos] ?? 'حرف'
      const extra = s.pos === 'NEG' ? (/^لَم/.test(s.lemma) ? 'حرف نفي وجزم وقلب' : /^لَن/.test(s.lemma) ? 'حرف نفي ونصب واستقبال' : base) : base
      add(s.pos === 'INL' ? extra : `${extra}، لا محل له من الإعراب`)
      const cl = /^(NS|VS|SC|CS|S)$/.test(s.cons) || (s.cons === '' && /^(صلة|خبر.*|حال|جواب.*|مفعول به|صفة)$/.test(s.rel) && /^(NEG|SUB|PRP|PRO|CERT|FUT|INTG)$/.test(s.pos))
      if (cl && NOMINAL_REL.test(s.rel)) add(s.pos === 'SUB' || s.pos === 'PRP' ? `والمصدر المؤول ${inMahal(s.rel, s)}` : clause('والجملة بعده', s), 'clause')
    }
  }
  return out
}
/** تصحيحات يدوية ظاهرة للمستخدم */
export const FIXES: Record<string, { note: string; set: Partial<Seg> }> = {
  '1:7:3:0': { note: 'مصحّح هنا، والمصدر كتب «معطوف»', set: { rel: 'صلة' } },
  '35:28:9:0': { note: 'مصحّح هنا، والمصدر عدّ الفعل منصوبًا', set: { mood: '', sign: 'rmq' } },
  '35:28:13:1': { note: 'مصحّح هنا، والمصدر كتب «خبر إن»', set: { rel: 'فاعل', refText: 'یَخۡشَى', ref: '28:9', sign: 'rd' } },
}
export const irabWord = (w: Word, at?: string): { seg: Seg; lines: Line[] }[] => w.segs.map((seg, i) => ({ seg, lines: irab(seg, at ? `${at}:${i}` : undefined, w.segs[i - 1]) }))
/** لون الكلمة: من المقطع الأساسي */
export function tint(w: Word): string {
  const s = w.segs.find(x => x.kase || x.pos === 'V') ?? w.segs.find(x => /^(PRON|DEM|REL|T|LOC)$/.test(x.pos))
  if (!s) return 'h'
  if (s.kase) return s.kase
  if (s.pos === 'V') return s.tense === 'i' && !/^i/.test(s.sign) ? (s.mood || 'r') : 'b'
  return 'b'
}
export { SIGNS, VSIGN, CASE }
export function morph(s: Seg): string {
  const p: string[] = []
  // المصدر يكتب همزة الجذر ألفًا، وليس في جذور العربية ألف أصلية. «هات» وحدها استثناء
  if (s.root) p.push(`الجذر: ${[...(s.root === 'هات' ? s.root : s.root.replace(/ا/g, 'أ'))].join(' ')}`)
  if (s.deriv) p.push({ ACT_PCPL: 'اسم فاعل', PASS_PCPL: 'اسم مفعول', VN: 'مصدر' }[s.deriv] ?? '')
  const g = s.pgn
  if (g && s.pos !== 'P') { const a: string[] = []
    if (g[0] === '1') a.push('متكلم'); if (g[0] === '2') a.push('مخاطب'); if (g[0] === '3') a.push('غائب')
    if (g.includes('M')) a.push('مذكر'); if (g.includes('F')) a.push('مؤنث')
    if (g.endsWith('S')) a.push('مفرد'); if (g.endsWith('D')) a.push('مثنى'); if (g.endsWith('P')) a.push('جمع'); p.push(a.join(' ')) }
  return p.filter(Boolean).join('، ')
}
export interface SyntaxArc { from: number; to: number; label: string; kind: string }
const ARC_LABEL: Record<string, string> = { 'صفة': 'نعت', 'المفعول لأجله': 'مفعول لأجله', 'بيان': 'عطف بيان', 'مجرور': 'مجرور' }
/** يستخرج روابط الإعراب داخل الآية الواحدة (المرتبط ← العامل/المتبوع) مع إزالة التكرار */
export function verseArcs(words: Word[], s: number, v: number, focus?: number): SyntaxArc[] {
  const out: SyntaxArc[] = [], seen = new Set<string>()
  for (let wi = 0; wi < words.length; wi++) {
    const w = wi + 1, word = words[wi], kind = tint(word)
    for (let si = 0; si < word.segs.length; si++) {
      const g = fixed(word.segs[si], `${s}:${v}:${w}:${si}`)
      if (!g.rel || !/^\d+:\d+$/.test(g.ref)) continue
      const [rv, rw] = g.ref.split(':').map(Number)
      if (rv !== v || rw < 1 || rw > words.length || rw === w) continue
      const k = `${w}->${rw}`
      if (seen.has(k)) continue
      seen.add(k)
      out.push({ from: w, to: rw, label: ARC_LABEL[g.rel] ?? g.rel, kind })
    }
  }
  return focus && focus > 0 ? out.filter(a => a.from === focus || a.to === focus) : out
}
