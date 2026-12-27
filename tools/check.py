"""Checks the course text: structure, lengths, quiz balance and wording. python3 tools/check.py [--links] FILES

The form of every file is described in CONTRIBUTING.md."""
import json,sys,re,urllib.request
bad=0
def strs(o,p=''):
    if isinstance(o,str): yield p,o
    elif isinstance(o,dict):
        for k,v in o.items(): yield from strs(v,p+'.'+k)
    elif isinstance(o,list):
        for i,v in enumerate(o): yield from strs(v,f'{p}[{i}]')
W=lambda s:len(s.split())
for f in [a for a in sys.argv[1:] if not a.startswith('--')]:
    E=[]; e=E.append
    try: d=json.load(open(f, encoding='utf-8'))
    except Exception as x: print(f,'NOT JSON',x); bad+=1; continue
    for p,s in strs(d):
        if '—' in s: e(f'{p}: em dash')
        if re.search(r' – ',s): e(f'{p}: spaced en dash')
        if re.search(r'\\(frac|sum|theta|text|cdot|times)|\$[^$\d][^$]*\$',s): e(f'{p}: LaTeX')
        if re.search(r'</?[a-z]+>',s) and '`' not in s: e(f'{p}: HTML tag outside code')
        if re.search(r'(?i)\b(delve|crucial|leverag|seamless|robustly|game.chang|it is important to note|in this lecture|unlock|dive into|landscape|testament|pivotal)',s): e(f'{p}: banned wording: '+re.search(r'(?i)\b(delve|crucial|leverag|seamless|robustly|game.chang|it is important to note|in this lecture|unlock|dive into|landscape|testament|pivotal)',s).group(0))
        if s.count('**')%2 or s.count('`')%2: e(f'{p}: unbalanced markup')
    if 'quiz' in d and 'ideas' in d:
        for k in 'id can why recall before watch ideas worked traps cost fails quiz explain cards read'.split():
            if k not in d: e('missing '+k)
        n=lambda k,a,b: a<=len(d.get(k) or [])<=b or e(f'{k}: {len(d.get(k) or [])} items, want {a}-{b}')
        n('before',3,3);n('watch',4,7);n('ideas',5,7);n('traps',2,3);n('quiz',6,6);n('explain',2,2);n('cards',6,8);n('read',1,3)
        if W(d['can'])>30: e('can too long')
        for i,x in enumerate(d['watch']):
            if x.get('do') not in('focus','watch','skim'): e(f'watch[{i}].do')
            if W(x['note'])>28: e(f'watch[{i}].note too long')
        if not 1<=sum(x['do']=='focus' for x in d['watch'])<=3: e('watch: want 1-3 focus rows')
        for i,x in enumerate(d['ideas']):
            if not 32<=W(x['plain'])<=130: e(f'ideas[{i}].plain has {W(x["plain"])} words')
            if not x.get('src'): e(f'ideas[{i}].src missing')
            if W(x['name'])>8: e(f'ideas[{i}].name too long')
        for i,x in enumerate(d['cards']):
            if W(x['b'])>38: e(f'cards[{i}].b too long')
        for i,x in enumerate(d['explain']):
            if not 3<=len(x['points'])<=4: e(f'explain[{i}].points')
    qs=(d.get('quiz') if isinstance(d,dict) else None) or []
    if qs:
        for i,x in enumerate(qs):
            if len(x['options'])!=4 or len(set(x['options']))!=4: e(f'quiz[{i}] options')
            if x['answer'] not in(0,1,2,3): e(f'quiz[{i}] answer')
            if any(re.search(r'(?i)all of the above|none of the above',o) for o in x['options']): e(f'quiz[{i}] all/none of the above')
        lo=sum(max(range(4),key=lambda j:len(x['options'][j]))==x['answer'] for x in qs)
        if lo>len(qs)*0.5: e(f'quiz: right answer is the longest option in {lo} of {len(qs)}')
        pos=[sum(x['answer']==j for x in qs) for j in range(4)]
        if max(pos)>max(2,len(qs)*0.4) or pos.count(0)>1: e(f'quiz: right answers by position {pos}, spread them')
    if '--links' in sys.argv:
        for p,s in strs(d):
            if s.startswith('http'):
                try:
                    r=urllib.request.urlopen(urllib.request.Request(s,headers={'User-Agent':'Mozilla/5.0'}),timeout=25)
                    if r.status!=200: e(f'{p}: {r.status} {s}')
                except Exception as x: e(f'{p}: {x} {s}')
    bad+=bool(E); print(('FAIL ' if E else 'ok   ')+f); [print('   -',x) for x in E]
sys.exit(bool(bad))
