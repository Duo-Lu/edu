"""Collects the week's posts and papers into content/news.json. Only titles, dates and links are kept.

python3 tools/news.py            add this week's digest (a second run on the same day only fills in sources that were missing)
A source that does not answer is skipped, and the others still make a digest.
"""
import datetime as dt, html, json, os, re, sys, urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FEEDS, OUT = ROOT + '/content/feeds.json', ROOT + '/content/news.json'
DAYS, PER_FEED, KEEP = 8, 3, 16
UTC = dt.timezone.utc

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; course-news)'})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read(20_000_000)

def when(s):
    s = (s or '').strip()
    try: d = parsedate_to_datetime(s)
    except (TypeError, ValueError):
        try: d = dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
        except ValueError: return None
    return (d if d.tzinfo else d.replace(tzinfo=UTC)).astimezone(UTC)

def clean(s):
    s = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html.unescape(s or ''))).strip()
    return re.sub(r'^[^\w\[("“]+', '', s)[:200]                     # titles sometimes begin with an emoji

def posts(feed):
    """RSS (item, link text, pubDate) and Atom (entry, link href, published) in one pass."""
    local = lambda e: e.tag.rsplit('}', 1)[-1]
    for it in ET.fromstring(get(feed['rss'])).iter():
        if local(it) not in ('item', 'entry'): continue
        f = {}
        for c in it:
            k = local(c)
            if k == 'link' and c.get('href'):
                if c.get('rel', 'alternate') == 'alternate': f.setdefault('link', c.get('href'))
            elif c.text: f.setdefault(k, c.text)
        yield dict(title=clean(f.get('title')), url=(f.get('link') or '').strip(), at=when(f.get('pubDate') or f.get('published') or f.get('updated')))

def papers(feed, now):
    """The papers that readers voted for most. main() keeps those of the last days."""
    seen = {}
    for month in sorted({(now - dt.timedelta(days=back)).strftime('%Y-%m') for back in (0, DAYS)}):      # by month: the site refuses week 53
        for p in json.loads(get(f'https://huggingface.co/api/daily_papers?month={month}&limit=100')):
            i = p['paper']['id']
            if re.fullmatch(r'[\w.\-/]+', i): seen[i] = dict(title=clean(p['title']), url=f'https://huggingface.co/papers/{i}', at=when(p['paper'].get('submittedOnDailyAt') or p['publishedAt']), votes=int(p['paper'].get('upvotes') or 0))
    return sorted(seen.values(), key=lambda p: -p['votes'])

def main():
    now = dt.datetime.now(UTC); today = now.date().isoformat()
    saved = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else []
    # Readers' ticks are stored by position, so today's items keep their places.
    old, items, failed = [d for d in saved if d['id'] != today], [x for d in saved if d['id'] == today for x in d['items']], []
    known, have = {x['url'] for d in saved for x in d['items']}, {x['source'] for x in items}
    for f in json.load(open(FEEDS, encoding='utf-8')):
        if f['name'] in have: continue
        try: found = papers(f, now) if 'papers' in f else sorted((p for p in posts(f) if p['at']), key=lambda p: p['at'], reverse=True)
        except Exception as e: failed.append(f['name']); print(f"skipped {f['name']}: {type(e).__name__}: {str(e)[:120]}", file=sys.stderr); continue
        fresh = [p for p in found if p['title'] and p['at'] and now - dt.timedelta(days=DAYS) <= p['at'] <= now + dt.timedelta(days=1) and re.match(r'https?://', p['url']) and p['url'] not in known]
        for p in fresh[:f.get('papers', PER_FEED)]:
            known.add(p['url'])
            items.append(dict(topic=f['topic'], source=f['name'], title=p['title'], date=p['at'].date().isoformat(), url=p['url'], **({'votes': p['votes']} if 'votes' in p else {})))
        print(f"{f['name']}: {min(len(fresh), f.get('papers', PER_FEED))} of {len(found)}")
    if not items: sys.exit('nothing new' if not failed else 'nothing new, and some sources failed: ' + ', '.join(failed))
    digests = sorted([dict(id=today, items=items), *old], key=lambda d: d['id'], reverse=True)[:KEEP]
    with open(OUT, 'w', encoding='utf-8') as fh:
        fh.write('[\n' + ',\n'.join('{"id": %s, "items": [\n%s\n]}' % (json.dumps(d['id']), ',\n'.join(json.dumps(x, ensure_ascii=False) for x in d['items'])) for d in digests) + '\n]\n')
    print(len(items), 'items for', today)

if __name__ == '__main__': main()
