"""يبني public/irab.json من Quranic Treebank (NoorBayan) ونص quranacademy/quran-text.
usage: python3 -I build_data.py Quranic.csv quran-uthmani.txt out_dir"""
import csv,re,unicodedata,json,gzip,base64,sys
from collections import Counter,defaultdict
from types import SimpleNamespace as NS
SRC,TXT,OUT=sys.argv[1:4]
q=[NS(**x) for x in csv.DictReader(open(SRC,encoding='utf-16',newline=''),delimiter='\t')]
for x in q:
    for c in ('chapter_id','verse_id','word_id','tok_id'): setattr(x,c,int(getattr(x,c)))
keys=sorted({(x.chapter_id,x.verse_id) for x in q if x.location!='_'})
V=[l for l in open(TXT,encoding='utf8').read().split('\n') if l.strip()]
assert len(keys)==len(V)==6236
def clean(s): return s.replace('\u200a','').replace('\u2060','')
MARK=re.compile('[\u0621-\u064a\u0671\u06cc]')
CL={'أ':'ا','إ':'ا','ٱ':'ا','آ':'ا','ى':'ي','ئ':'ي','ی':'ي','ؤ':'و'}
def units(s):
    """قائمة (حرف مصنّف, بداية) لكل حرف أساسي"""
    out=[];i=0
    while i<len(s):
        c=s[i]
        if '\u0621'<=c<='\u063a' or '\u0641'<=c<='\u064a' or c in '\u0671\u06cc': out.append((CL.get(c,c),i))
        elif c=='\u0640':
            j=i+1
            if j<len(s) and unicodedata.combining(s[j]) and '\u0654' in s[j:j+2]: out.append(('ء',i))
        i+=1
    return out
T=[x for x in q if x.location!='_']
text={};stats=Counter();warn=[]
wordsegs={}
gb=defaultdict(lambda:defaultdict(list))
for x in sorted(T,key=lambda x:x.tok_id): gb[(x.chapter_id,x.verse_id)][x.word_id].append(x)
for k,line in zip(keys,V):
    ws=[x for x in clean(line).split(' ') if x]
    # علامات منفصلة (سجدة، ربع) تلتصق بما قبلها/بعدها
    disp=[];pend=''
    for x in ws:
        if MARK.search(x): disp.append(pend+x);pend=''
        elif disp: disp[-1]+=' '+x
        else: pend+=x+' '
    if k[1]==1 and k[0] not in (1,9): disp=disp[4:]
    g=gb[k]; ids=sorted(g)
    if len(disp)!=len(ids):
        # بعد ما: كلمة واحدة في المصدر وكلمتان في النص
        out=[];i=0
        for w in ids:
            need=len(ids)-len(out)
            if len(disp)-i>need and ((disp[i].startswith('بَعۡدَ') and disp[i+1].startswith('مَا')) or disp[i].startswith('إِلۡ')):
                out.append(disp[i]+' '+disp[i+1]);i+=2
            else: out.append(disp[i]);i+=1
        disp=out
        if i!=len([x for x in ws if MARK.search(x)])-(4 if k[1]==1 and k[0] not in(1,9) else 0): warn.append(('LEN',k))
    text[k]=disp
    for w,d in zip(ids,disp):
        toks=g[w]
        tu=[units(bwtext) for bwtext in [z.uthmani_token for z in toks]]
        du=units(d); flat=[c for t in tu for c,_ in t]; dl=[c for c,_ in du]
        parts=None
        if flat!=dl:
            t2=[units(re.sub('\u0640(?!\u0654)','\u0640\u0654',b.replace('\u0640\u0670','\u0670'))) for b in [z.uthmani_token for z in toks]]
            if [c for t in t2 for c,_ in t]==dl: tu=t2;flat=dl
        if flat==dl or (len(flat)==len(dl) and sum(a!=b for a,b in zip(flat,dl))<=2):
            stats['exact' if flat==dl else 'near']+=1
            cut=[];n=0
            for t in tu: cut.append(n);n+=len(t)
            if all(len(t) for t in tu):
                pos=[0]+[du[c][1] for c in cut[1:]]+[len(d)]
                parts=[d[pos[i]:pos[i+1]] for i in range(len(tu))]
        if parts is None and flat==dl and len(tu)>1 and not tu[-1] and all(tu[:-1]):
            stats['yaa']+=1
            cut=[];n=0
            for t in tu[:-1]: cut.append(n);n+=len(t)
            pos=[0]+[du[c][1] for c in cut[1:]]+[len(d)]
            parts=[d[pos[i]:pos[i+1]] for i in range(len(tu)-1)]+['']
        if parts is None:
            stats['nosplit']+=1; warn.append((k,w,d,[z.uthmani_token for z in toks]))
        wd=d
        for i,t in enumerate([z.tid for z in toks]): wordsegs[t]=(parts[i] if parts else (wd if len(tu)==1 else None))
print(stats,len(warn),warn[:30])

DIA='\u064b-\u0652\u06e1\u08f0-\u08f3'
def tail(t):
    """آخر حرف أساسي وعلاماته، بعد حذف علامات الوقف"""
    t=re.sub('[\u06d6-\u06dc\u06de\u06e9 \u06df\u06e5\u06e6\u06e2\u06ed\u06e7\u06e8]','',t)
    m=re.search('([\u0621-\u063a\u0641-\u064a\u0671\u06cc\u0640])([^\u0621-\u063a\u0641-\u064a\u0671\u06cc\u0640]*)$',t)
    return (m[1],m[2],t) if m else ('','',t)
def har(m):
    for ch,h in (('\u064f','u'),('\u064c','u'),('\u08f1','u'),('\u064e','a'),('\u064b','a'),('\u08f0','a'),('\u0650','i'),('\u064d','i'),('\u08f2','i'),('\u06e1','o'),('\u0652','o')):
        if ch in m: return h
    return ''
def L(s): return ''.join(c for c,_ in units(s))
def sign(row,t,nxt):
    """رمز علامة الإعراب أو البناء، أو '' إن لم تكن القاعدة أكيدة"""
    if not t: return ''
    b,m,full=tail(t); h=har(m); letters=L(t); pos=row.pos
    # تنوين النصب قبل الألف: ـًا
    if b in 'اىی' and not h:
        m2=re.search('[\u064b\u08f0\u064e]\u06e2?$',re.sub('[\u06d6-\u06dc]','',full)[:-1].rstrip())
        body=full[:full.rfind(b)]
        tanwin=bool(re.search('[\u064b\u08f0]\u0651?$|\u064e\u06e2$',re.sub('','',body)))
    else: tanwin=False
    # تنوين مقلوب ميمًا قبل الباء: فتحة ثم ميم صغيرة ثم ألف، والفتحة ظاهرة
    if re.search('\u064e\u0651?\u06e2ا',t): tanwin=True
    nx=nxt is not None
    if row.nominal_case!='_' and pos in('N','PN','ADJ','T','LOC'):
        c={'NOM':'r','ACC':'n','GEN':'j'}[row.nominal_case]
        lem=L(row.lemma_ar)
        if nx and nxt.pos=='PRON' and nxt.person=='1' and L(nxt.uthmani_token) in('ي',''): return 'cya'
        if letters in('قبل','بعد','حيث') and h=='u' and c!='r': return c+'dz'
        num=row.number; g=row.gender
        if lem=='لدن' or letters=='عشرة' and h=='a' and c=='j' or letters in('اثنا','اثنتا') and c!='r': return ''
        if num=='D' and re.search('(ان|ا)$',letters) and c=='r': return 'ralif'
        if num=='D' and re.search('(ين|ي)$',letters) and c!='r': return c+'ya2'
        if num=='P' and lem:
            # جمع مذكر سالم: الواو أو الياء حرف مد ساكن بعده نون مفتوحة، أو بلا نون عند الإضافة
            f2=re.sub('[\u06d6-\u06dc\u06de \u06e4\u06df\u0640]','',t)
            m3=re.search('([\u064e\u064f\u0650])\u0651?([ویي])\u06e1?ن\u064e$',f2) or (nx and nxt.pos=='PRON' or row.uthmani_token) and re.search('([\u064f\u0650])\u0651?([ویي])ا?$',f2)
            if m3:
                w=m3[2]=='و'; full_=f2.endswith('ن\u064e'); suf=2 if full_ else (2 if letters.endswith('وا') else 1)
                base=re.sub('(ون|ين)$','',lem); st=letters[:-suf].replace('ا','')
                cand={base.replace('ا','')} if base!=lem else {lem.replace('ا','')}|({lem[:-1].replace('ا','')} if full_ and lem.endswith('ي') else set())
                if st in cand and (w==(c=='r')): return 'rwaw' if w else c+'ya'
        if row.lemma_ar and lem in('اب','اخ','حم','ءاب') and letters in('ابو','ابا','ابي','اخو','اخا','اخي') and (nx or not tanwin and (row.chapter_id,row.verse_id)!=(26,86)): return {'ابو':'r5','اخو':'r5','ابا':'n5','اخا':'n5','ابي':'j5','اخي':'j5'}[letters] if {'و':'r','ا':'n','ي':'j'}[letters[-1]]==c else ''
        if letters in('ذو','ذا','ذي') and row.lemma_ar.startswith('ذ'): return {'ذو':'r5','ذا':'n5','ذي':'j5'}[letters] if {'ذو':'r','ذا':'n','ذي':'j'}[letters]==c else ''
        if tanwin:
            if b in 'ىی': return c+'mq'
            return 'nf' if c=='n' else ''
        if b in 'ىی' and (not h) and ('\u0670' in m or (b=='ى')): return c+'mq'
        if b=='ا' and not h: return c+'mq' if re.search('\u064e[^\u0621-\u064a]*$',full[:-1]) else ''
        if b in 'یي' and not h and c in 'rj' and re.search('\u0650$',full[:-1]): return c+'mn'
        if h=='i' and c=='r' and re.search('[\u064d\u08f2]',m): return 'rmn'
        if c=='r' and h=='u': return 'rd'
        if c=='j' and h=='i': return 'jk'
        if c=='n' and h=='a': return 'nf'
        if c=='n' and h=='i' and num=='P' and re.search('ا?ت$',letters): return 'nk'
        if c=='j' and h=='a' and not re.search('[\u064b\u08f0]',m) and not letters.endswith('ين'): return 'jf'
        return ''
    if pos=='V':
        a=row.verb_aspect; pg=row.pgn; weak=row.root_ar[-1:] in 'ويى'
        h=h or ('o' if b not in 'اىیيو' else ''); subj=nxt.uthmani_token if (nx and nxt.pos=='PRON') else ''
        emph=nx and nxt.suffix=='EMPH:n'
        if a=='PERF':
            if subj and L(subj)[:1]=='و' and pg.endswith('MP') and pg[0]=='3': return 'pd'
            if b in 'ىی' and not h or (b=='ا' and not h): return 'pfm'
            if h=='o': return 'ps' if pg not in('3FS',) else 'pf0'
            if h=='u' : return 'pd'
            if h=='a': return 'pf'
            return ''
        if a=='IMPF':
            mood={'_':'r','MOOD:SUBJ':'n','MOOD:JUS':'z'}[row.verb_mood]
            if pg in('3FP','2FP'): return 'inis'
            if emph and pg in('3MS','3FS','2MS','1S','1P'): return 'iemph'
            if pg in('3MP','2MP','2D','3MD','3FD','2MD','2FD','3D','2FS'): return {'r':'5r','n':'5n','z':'5z'}[mood] if not emph else ''
            if mood=='r': return 'rd' if h=='u' else ('rmq' if b in 'ىی' and re.search('\u064e$|\u0670$',re.sub('[\u0640]','',full.rstrip(b))+m if 0 else full[:full.rfind(b)]) else ('rth' if b in 'یيو' and not h else ('rmq' if b=='ا' and not h else '')))
            if mood=='n': return 'nf' if h=='a' else ('nmq' if b in 'ىیا' and not h else '')
            if h=='o': return 'zs'
            if weak and h: return 'zh'
            if h=='i': return 'zi'
            if h=='a' and '\u0651' in m: return 'zsh'
            if h=='a' or h=='u' and weak: return 'zh' if weak else ''
            return ''
        if a=='IMPV':
            if pg in('2FP',): return 'inis2'
            if pg in('2MP','2D','2MD','2FD','2FS'): return 'mh'
            if h=='o': return 'ms'
            if weak and h: return 'mill'
            if h=='i': return 'mi'
            return ''
    return ''
N2=lambda x:'' if x in('_','-','ـ') else x
FIX={'مستثني':'مستثنى'}
def fixrel(x):
    x=FIX.get(x,x)
    x=x.replace('لاكن','لكن')
    m=re.match('(اسم|خبر) (.+)$',x)
    if m:
        v=m[2]
        kana={'يكون','تكون','يكن','تكن','كون','يك','ك','كن','اكون','اكن','نكون','نكن','نك','تك','كانت'}
        if v in kana: v='كان'
        v={'يكاد':'كاد','تكاد':'كاد','اكاد':'كاد','يصبح':'أصبح','تصبح':'أصبح','اصبحت':'أصبح','يزال':'زال','دم':'دام','لس':'ليس','تفتاء':'تفتأ','ليست':'ليس'}.get(v,v)
        x=m[1]+' '+v
    return x
sent={}
for x in q: sent[(x.sentence_id,x.token_id)]=x
khabar=defaultdict(list);elided=defaultdict(list)
for x in q:
    if x.rel_label_ar=='خبر': khabar[(x.sentence_id,x.ref_token_id)].append(x)
    if x.location=='_' and x.rel_label_ar not in('root','NonRel','_'): elided[(x.sentence_id,x.ref_token_id)].append((fixrel(x.rel_label_ar),x.uthmani_token.strip('()')))
out=[[] for _ in range(114)]; sg=Counter(); ns=[]; conf=0
EXP={'فاعل':'NOM','نائب فاعل':'NOM','خبر':'NOM','مفعول به':'ACC','حال':'ACC','تمييز':'ACC','مفعول مطلق':'ACC','المفعول لأجله':'ACC','مضاف إليه':'GEN','مجرور':'GEN'}
rows=sorted(T,key=lambda x:(x.chapter_id,x.verse_id,x.word_id,x.tok_id)); before={b.tid:a for a,b in zip(rows,rows[1:])}
for i,x in enumerate(rows):
    nxt=rows[i+1] if i+1<len(rows) and (rows[i+1].chapter_id,rows[i+1].verse_id,rows[i+1].word_id)==(x.chapter_id,x.verse_id,x.word_id) else None
    S=out[x.chapter_id-1]
    while len(S)<x.verse_id: S.append([[d,[]] for d in text[(x.chapter_id,x.verse_id)]] if len(S)+1==x.verse_id else None)
    t=wordsegs[x.tid]; sn=sign(x,t,nxt)
    # ما فيه «أل» لا يُمنع من الصرف، ففتحته مع الجر تعني خطأ في حالة المصدر
    pv=before.get(x.tid); odd=sn=='jf' and pv is not None and pv.pos=='DET' and (pv.chapter_id,pv.verse_id,pv.word_id)==(x.chapter_id,x.verse_id,x.word_id)
    if odd: sn=''
    if x.nominal_case!='_' or x.pos=='V': sg[(x.pos if x.pos=='V' else 'N',x.nominal_case if x.pos!='V' else x.verb_aspect,sn)]+=1
    if not sn and (x.nominal_case!='_' or x.pos=='V'): ns.append((x.location,t,x.nominal_case,x.verb_aspect,x.verb_mood,x.pgn,x.lemma_ar))
    rel=fixrel(x.rel_label_ar); ref='';rt=''
    if rel in('root','NonRel','_'): rel=''
    else:
        y=sent.get((x.sentence_id,x.ref_token_id))
        if y is not None:
            if y.location=='_': ref='-'; rt=y.uthmani_token.strip('()').replace('*','')
            else: ref=f'{y.verse_id}:{y.word_id}' ; rt=wordsegs[y.tid] or y.uthmani_token
            z=before.get(y.tid) if ref!='-' else None
            if z is not None and z.pos=='DET' and (z.chapter_id,z.verse_id,z.word_id)==(y.chapter_id,y.verse_id,y.word_id): rt=(wordsegs[z.tid] or z.uthmani_token)+rt
            if y is x or y.tid==x.tid: ref=rt=''
    kb=khabar.get((x.sentence_id,x.token_id),[]); k=''
    if kb: k='x' if all(z.location=='_' for z in kb) else '1'
    c=x.nominal_case
    bad=1 if (rel in EXP and c!='_' and c!=EXP[rel] and x.pos in('N','PN','ADJ') and x.constituent_label not in('NS','VS','S','SC','CS') and not k) else 0
    if odd: bad=1
    # التابع المقصور لا تظهر حالته، فإن خالفت حالة متبوعه في المصدر ننبّه ولا نعتمدها
    if not bad and x.pos in('N','PN','ADJ') and sn.endswith('mq') and rel in('صفة','معطوف','بدل','توكيد') and ref and ref!='-':
        yc=y.nominal_case if y.nominal_case!='_' else EXP.get(fixrel(y.rel_label_ar),'_')
        if yc!='_' and yc!=c: bad=1
    conf+=bad
    seg=[t if t is not None else x.imlaai_token,x.pos,rel,ref,re.sub('[\u06d6-\u06dc\u06de\u06e9 ]','',rt),N2(x.constituent_label),{'NOM':'r','ACC':'n','GEN':'j'}.get(c,''),
      {'MOOD:JUS':'z','MOOD:SUBJ':'n'}.get(x.verb_mood,''),{'PERF':'p','IMPF':'i','IMPV':'m'}.get(x.verb_aspect,''),1 if x.verb_voice=='PASS' else 0,N2(x.pgn),
      N2(x.derived_nouns),N2(x.lemma_ar),N2(x.root_ar),N2(x.verb_form).strip('()'),N2(x.special_group),N2(x.prefix) or N2(x.suffix),k,sn,elided.get((x.sentence_id,x.token_id),0),bad]
    while seg and seg[-1] in('',0): seg.pop()
    S[x.verse_id-1][x.word_id-1][1].append(seg)
print('conflicts',conf); 
for a,b in sorted(sg.items(),key=str): print(a,b)
import random; random.seed(1); print(len(ns)); print(random.sample(ns,60))
assert all(w[1] for s in out for v in s for w in v), 'كلمة بلا تحليل'
packed=[base64.b64encode(gzip.compress(json.dumps(s,ensure_ascii=False,separators=(',',':')).encode(),9,mtime=0)).decode() for s in out]
json.dump(packed,open(OUT+'/irab.json','w'),separators=(',',':'))
import os; print('size',os.path.getsize(OUT+'/irab.json'))
