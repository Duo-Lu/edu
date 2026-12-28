"""Turns the course text in content/ into the files that the site loads (site/data/).

python3 tools/build.py            then: python3 -m http.server -d site 8000
python3 tools/build.py --readme   also rewrites the table of weeks in README.md
Only the Python standard library is needed.
"""
import json, os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); B, A = ROOT + '/content', ROOT + '/site/data'
J = lambda p: json.load(open(p, encoding='utf-8'))
SITE, FEEDS = J(B + '/site.json'), J(B + '/feeds.json')
PATH = '/' + SITE['url'].split('/', 3)[3]
for page, want in (('index.html', [SITE['url'], SITE['repo']]), ('404.html', [f'href="{PATH}app.css"', f'href="{PATH}"'])):       # these two pages work without the data files
    if miss := [x for x in want if x not in open(f'{ROOT}/site/{page}', encoding='utf-8').read()]: sys.exit(f'site/{page} and content/site.json have different addresses: {miss[0]} is missing')
man = J(B + '/lectures.json'); L = {l['id']: l for l in man}

UNITS = [
 dict(id='model', name='Model', short='Model', title='How a model works and trains', about='What tokens, layers and GPUs really do, and how one model is trained on many machines.', **{'from': 1, 'to': 4}),
 dict(id='serving', name='Serving', short='Serving', title='How a model is served', about='Why generation is slow, where the memory goes, and what makes long agent runs cheap or expensive.', **{'from': 5, 'to': 7}),
 dict(id='training', name='Post-training', short='Training', title='How agents are trained', about='Fine-tuning, rewards and reinforcement learning, and the systems that run them.', **{'from': 8, 'to': 11}),
 dict(id='agents', name='Agents', short='Agents', title='How agents are designed', about='Memory, planning, coding agents, several agents at once, and search.', **{'from': 12, 'to': 14}),
 dict(id='evaluation', name='Evaluation', short='Evals', title='How to know if it works', about='Good data, fair benchmarks, model judges, safety and trust.', **{'from': 15, 'to': 16}),
]
unit_of = lambda w: next(u['id'] for u in UNITS if u['from'] <= w <= u['to'])
LABS = [
 ('train', 'model', 'What one training run costs', 'How many GPU days and dollars does it take to train a 7 billion parameter model?', ['cs336-02', 'cs336-05', 'cs336-07']),
 ('kv', 'serving', 'How many requests fit on one GPU', 'Every request keeps its KV cache in GPU memory. How many can one server hold?', ['cs336-10', 'llmsys-20', 'llmsys-26']),
 ('cache', 'serving', 'What a long agent run costs', 'An agent sends its whole history again on every turn. How much does prompt caching save?', ['cmu-03', 'llmsys-21']),
 ('grpo', 'training', 'GRPO advantages by hand', 'Eight tries at one task: which ones push the model, and how hard?', ['cs336-16', 'cmu-09', 'cmu-11']),
 ('chain', 'agents', 'Why long tasks fail', 'If every step is 97% right, how often does a 40-step task succeed? What do checks change?', ['cmu-05', 'cmu-06']),
 ('passk', 'evaluation', 'pass@k and pass^k', 'Best of k tries, or all of k tries? The same agent gets very different scores.', ['cs329z-12', 'cmu-22']),
 ('size', 'evaluation', 'How many tasks a benchmark needs', 'Is a 3-point gain real, or luck?', ['cs329z-11', 'cs329z-12']),
]
TOPICS = [('Models', 'model'), ('Serving', 'serving'), ('Post-training', 'training'), ('Agents', 'agents'), ('Evaluation', 'evaluation')]
SOURCES = [
 ('CS336', 'Spring 2026', 'Stanford CS336, Language Modeling from Scratch', 'https://cs336.stanford.edu', 'Models, GPUs, parallel training, inference and post-training. Assignment 1 comes from here.'),
 ('11-768', 'Fall 2026', 'CMU 11-768, AI Agents', 'https://www.cmu-agents.com/#/schedule', 'Context, memory, planning, coding agents, RL for agents and safety. Assignments 3 and 4 come from here.'),
 ('11-868', 'Fall 2026', 'CMU 11-868, LLM Systems', 'https://llmsystem.github.io/llmsystem2026fall/', 'Serving systems: vLLM, SGLang, split prefill and decode, LMCache. Slides only.'),
 ('CS329Z', 'Fall 2026', 'Stanford CS329Z, Engineering AI Agents', 'https://cs329z.stanford.edu', 'Data, benchmarks and model judges.'),
]

# ---- content
lessons = {l['id']: J(f"{B}/lessons/{l['id']}.json") for l in man}
hw = []
for i, (n, rel, due) in enumerate([(17, 1, 7), (6, 5, 6), (14, 8, 11), (9, 12, 14), (5, 15, 16)], 1):      # sessions, opens, due
    h = J(f'{B}/hw/hw{i}.json'); assert len(h['sessions']) == n and h['release'] == rel and h['due'] == due, (i, len(h['sessions'])); hw.append(h)
weeks = J(B + '/weeks.json')
for w in weeks: w['unit'] = unit_of(w['week'])
checks = J(B + '/checkpoints.json')
for c in checks: c['ready'] = [(x[8].upper() + x[9:]) if x.startswith('You can ') else x for x in c['ready']]
place = J(B + '/placement.json')
news = J(B + '/news.json') if os.path.exists(B + '/news.json') else []

# ---- schedule: week, day (0 = Monday), type, reference
tasks = []
GUIDE = 25      # minutes for a lesson's study guide, on top of the lecture
def add(w, d, typ, ref=None, n=None, **k):
    if typ == 'watch': l = L[ref]; t = dict(id='watch-' + ref, title=l['title'], min=l['min'] + GUIDE, short=('Watch: ' if l['video'] else 'Read: ') + l['title'])
    elif typ == 'quiz': l = L[ref]; t = dict(id='quiz-' + ref, title='Quiz: ' + l['title'], min=20 if l['video'] else 15)
    elif typ == 'build': h = hw[int(ref[2]) - 1]; s = h['sessions'][n - 1]; t = dict(id=f'{ref}-{n}', title=s['title'], min=s['min'], n=n, short='Build: ' + s['title'])
    elif typ == 'review': t = dict(id=f'week-{w}', title='One page of notes, then the news', min=45, short='Week review')
    elif typ == 'check': u = next(u for u in UNITS if u['id'] == ref); t = dict(id='check-' + ref, title='Checkpoint: ' + u['title'][0].lower() + u['title'][1:], min=50, short='Checkpoint')
    tasks.append({**t, 'w': w, 'd': d, 'type': typ, **({'ref': ref} if ref else {}), **k})
num = {f'hw{i}': 0 for i in range(1, 6)}
def build(w, d, h): num[h] += 1; add(w, d, 'build', h, num[h])
by = lambda w: [l['id'] for l in man if l['week'] == w]
CHECK = {4: 'model', 6: 'serving', 11: 'training', 14: 'agents', 16: 'evaluation'}
for w in range(1, 17):
    ls = by(w); h = 'hw1' if w < 5 or w == 7 else 'hw2' if w < 7 else 'hw3' if w < 12 else 'hw4' if w < 15 else 'hw5'
    if w == 5 or w == 6:
        a, b, c = ls; add(w, 0, 'watch', a); add(w, 1, 'quiz', a); build(w, 1, h); add(w, 2, 'watch', b); add(w, 2, 'watch', c); add(w, 3, 'quiz', b); add(w, 3, 'quiz', c); build(w, 3, h); build(w, 4, h)
    elif w in (7, 11):
        for d in range(5): build(w, d, h)
    elif w == 16:
        a, b, c = ls; add(w, 0, 'watch', a); add(w, 1, 'quiz', a); add(w, 1, 'watch', b); add(w, 2, 'watch', c); add(w, 3, 'quiz', b); add(w, 3, 'quiz', c); build(w, 3, h); build(w, 4, h)
    else:
        a, b = ls; add(w, 0, 'watch', a); add(w, 1, 'quiz', a); build(w, 1, h); add(w, 2, 'watch', b); add(w, 3, 'quiz', b); build(w, 3, h); build(w, 4, h)
    add(w, 5, 'review')
    if w in CHECK: add(w, 5, 'check', CHECK[w])
assert [num[f'hw{i}'] for i in range(1, 6)] == [len(h['sessions']) for h in hw], num
assert sum(t['type'] == 'watch' for t in tasks) == 31 == sum(t['type'] == 'quiz' for t in tasks)
warm = [
 dict(id='warm-placement', title='Find your starting point: 15 questions', min=20, href='#placement'),
 dict(id='warm-harness', title='Read Lilian Weng on agent harnesses', min=40, href='https://lilianweng.github.io/posts/2026-07-04-harness/', url='https://lilianweng.github.io/posts/2026-07-04-harness/'),
 dict(id='warm-cmu', title='Watch CMU 11-768 lecture 1, the overview of agents', min=67, href='https://www.youtube.com/watch?v=UwfjzyLnvMg', url='https://www.youtube.com/watch?v=UwfjzyLnvMg'),
 dict(id='warm-setup', title='Get the code of assignment 1 running (the first half of session 1)', min=30, href='#hw1-s1'),
]
tasks = [{**t, 'w': 0, 'd': 0, 'type': 'warm'} for t in warm] + tasks
assert len({t['id'] for t in tasks}) == len(tasks)

keep = ('id', 'unit', 'week', 'title', 'course', 'num', 'teacher', 'video', 'min', 'slides', 'note', 'more')
course = dict(url=SITE['url'], repo=SITE['repo'], units=UNITS, weeks=weeks, tasks=tasks, lessons=[{k: l[k] for k in keep if l.get(k)} | {'note': l.get('note', '')} for l in man], hw=hw,
  labs=[dict(zip(('id', 'unit', 'title', 'ask', 'lessons'), x)) for x in LABS], topics=[dict(name=a, unit=b) for a, b in TOPICS],
  feeds=[{k: f[k] for k in ('name', 'url', 'why')} for f in FEEDS], sources=[dict(zip(('code', 'term', 'name', 'url', 'why'), x)) for x in SOURCES],
  ideas=[dict(l=i, name=x['name'], plain=x['plain']) for i, d in lessons.items() for x in d['ideas']])
cards = [dict(id=f'{i}-{k}', l=i, f=c['f'], b=c['b']) for i, d in lessons.items() for k, c in enumerate(d['cards'], 1)]

shutil.rmtree(A, ignore_errors=True); os.makedirs(A + '/lessons')
# One record per line, so that a later edit can find and change a single sentence.
def W(p, v):
    one = lambda x: json.dumps(x, ensure_ascii=False)
    lst = lambda x: '[\n' + ',\n'.join(map(one, x)) + '\n]' if isinstance(x, list) and x and isinstance(x[0], dict) else one(x)
    out = lst(v) if isinstance(v, list) else '{\n' + ',\n'.join(f'{one(k)}: {lst(x)}' for k, x in v.items()) + '\n}'
    assert json.loads(out) == v; open(f'{A}/{p}', 'w', encoding='utf-8').write(out + '\n')
W('course.json', course); W('cards.json', cards); W('checkpoints.json', checks); W('placement.json', place); W('news.json', news)
for i, d in lessons.items(): W(f'lessons/{i}.json', d)

# ---- the list of weeks in README.md: python3 tools/build.py --readme
if '--readme' in sys.argv:
    mark = '<!-- weeks: written by tools/build.py --readme -->'; p = ROOT + '/README.md'; text = open(p, encoding='utf-8').read().split(mark); assert len(text) == 3
    row = lambda l: f"[{l['title']}]({l['video'] or l['slides']}) ({l['course']}, {l['num']})"
    rows = ['| Week | Topic | Lectures | Build |', '|---|---|---|---|']
    for w in weeks:
        h = next(x for x in hw if any(t.get('ref') == x['id'] and t['w'] == w['week'] for t in tasks))
        rows.append(f"| {w['week']} | {w['title']} | {'<br>'.join(row(L[i]) for i in by(w['week'])) or 'No new lectures'} | {h['title']} |")
    open(p, 'w', encoding='utf-8').write(text[0] + mark + '\n' + '\n'.join(rows) + '\n' + mark + text[2])
print(len(tasks), 'tasks', round(sum(t['min'] for t in tasks if t['w']) / 60), 'hours', [round(sum(t['min'] for t in tasks if t['w'] == w) / 60, 1) for w in range(1, 17)], len(cards), 'cards')
print({f: os.path.getsize(f'{A}/{f}') for f in os.listdir(A) if f.endswith('.json')})
