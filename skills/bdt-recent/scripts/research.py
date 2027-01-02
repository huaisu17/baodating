"""Baodating adapter for last30days v5.1.2. Python 3.10+, standard library."""
import argparse
from copy import copy
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))
from l30 import dedupe, devto, fusion, hackernews, http, schema, signals
import updates

VERSION = 'last30days/5.1.2'
SOURCES = ('hackernews', 'devto')
AVAILABLE = (*SOURCES, *http.TOPICS, 'crossref')
PUBLIC = re.compile(r'[\w .+#-]{1,90}')
MAX_ROWS = 60


def collect(source, query, start, end):
    """Never convert an upstream error to a successful zero-hit search."""
    try:
        if source in http.GITHUB:
            return updates.github(query, source), 'ok'
        if source in http.TOPICS:
            return updates.rss(source), 'ok'
        if source == 'crossref':
            return updates.crossref(query, start, end), 'ok'
        if source == 'rss':
            return updates.rss(query), 'ok'
        if source == 'hackernews':
            payload = hackernews.search_hackernews(query, start, end, 'quick')
            rows = hackernews.parse_hackernews_response(payload, query)
        elif source == 'devto':
            tag = devto.normalize_tag(query)
            payload = devto.search_devto(query, start, end, depth='quick',
                                        tags=[tag] if 2 <= len(tag) <= 30 else [])
            rows = devto.parse_devto_response(payload, query)
        else:
            raise ValueError('Unknown source')
        error = 'error' in payload or payload.get('errors') or payload.get('partial_error')
        return rows, 'partial' if error and rows else 'error' if error else 'ok'
    except Exception as exc:
        return [], 'error:' + type(exc).__name__


def text(value, limit):
    return value.strip()[:limit] if isinstance(value, str) else ''


def normalize(row, source, start, end):
    if not isinstance(row, dict):
        return None
    title = text(row.get('title'), 300)
    url = text(row.get('url') or row.get('hn_url'), 1500)
    day = text(row.get('date'), 10)
    try:
        parts = urlsplit(url)
        if (not title or parts.scheme not in {'http','https'} or not parts.hostname
                or parts.username is not None or re.search(r'[\s\\]', url)
                or date.fromisoformat(day).isoformat() != day or not start <= day <= end):
            return None
    except ValueError:
        return None
    raw = row.get('engagement')
    counts = {k:v for k,v in raw.items() if k in {'comments','points','reactions','likes','views'}
              and type(v) is int and 0 <= v <= 10**12} if isinstance(raw,dict) else {}
    body = text(row.get('text'), 480)
    return schema.SourceItem(item_id=text(row.get('id'), 96) or url, source=source,
        title=title, body=body, snippet=body, url=url, author=text(row.get('author'),80),
        published_at=day, date_confidence='high', engagement=counts,
        metadata={'discussion':text(row.get('hn_url'),180)})


def rank_topic(items, queries, end, days):
    # Fetch a subscription once. Score all aliases locally, keeping the strongest match.
    best = {}
    for term in queries:
        scored = signals.annotate_stream([copy(i) for i in items], term, 'strict_recent', end, days)
        for item in scored:
            if item.local_relevance <= 0:
                continue
            if item.url not in best or item.local_rank_score > best[item.url].local_rank_score:
                best[item.url] = item
    return sorted(best.values(), key=lambda item: item.local_rank_score, reverse=True)


def run(queries, days=30, *, today=None, extra=None, fetch=collect, repo='', feed='', sources=None):
    queries = list(dict.fromkeys(q.strip() for q in queries))
    if not 1 <= len(queries) <= 3 or not all(PUBLIC.fullmatch(q) and re.search(r'\w',q) for q in queries):
        raise ValueError('Use 1 to 3 short public keywords')
    if not 1 <= days <= 365:
        raise ValueError('Window must be between 1 and 365 days')
    if repo:
        http.github_url(repo, 'issues')
    if feed and feed not in http.FEEDS:
        raise ValueError('Unsupported official feed')
    if extra is not None and (repo or feed or sources is not None):
        raise ValueError('Offline data cannot be combined with online sources')
    selected = SOURCES if sources is None else tuple(sources)
    if (not 1 <= len(selected) <= 4 or len(set(selected)) != len(selected)
            or any(s not in AVAILABLE for s in selected)):
        raise ValueError('Choose 1 to 4 distinct supported sources')
    until = today or datetime.now(updates.UTC8).date()
    start, end = (until-timedelta(days=days-1)).isoformat(), until.isoformat()
    streams, audit, units = {}, [], []
    if extra is None:
        repeated = tuple(s for s in selected if s in SOURCES)
        requests = [(q,repeated) for q in queries] if repeated else []
        requests.extend((queries[0],(src,)) for src in selected if src not in SOURCES)
        if repo:
            requests.append((repo,tuple(http.GITHUB)))
        if feed:
            requests.append((feed,('rss',)))
        tasks = [(i,source,q) for i,(q,sources) in enumerate(requests) for source in sources]
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = [pool.submit(fetch,source,q,start,end) for _,source,q in tasks]
        batches = [(i,src,*result.result()) for (i,src,_),result in zip(tasks,results)]
    else:
        if not isinstance(extra,list) or len(extra)>MAX_ROWS:
            raise ValueError('Expected a JSON array of at most 60 rows')
        requests = [(q,('web',)) for q in queries]
        batches = [(i,'web',extra,'ok') for i in range(len(queries))]
    for i,(q,sources) in enumerate(requests):
        units.append(schema.SubQuery(f'q{i}',q,q,list(sources)))
    for i,src,rows,state in batches:
        query = requests[i][0]
        items = [v for row in rows[:MAX_ROWS] if (v:=normalize(row,src,start,end))]
        if src in http.TOPICS:
            ordered = rank_topic(items, queries, end, days)
        else:
            ordered = signals.annotate_stream(items, query, 'strict_recent', end, days)
        relevant = [x for x in ordered if x.local_relevance > 0]
        # Two versions of a product often have almost identical release notes.
        # Distinct canonical release/issue URLs identify separate events.
        if src in ('releases','issues','rss','crossref') or src in http.TOPICS:
            by_url = {}
            for item in relevant:
                by_url.setdefault(item.url, item)
            kept = list(by_url.values())
        else:
            kept = dedupe.dedupe_items(relevant)
        streams[(units[i].label,src)] = kept
        audit.append(dict(query=query,source=src,status=state,received=len(rows),
                          in_window=len(items),kept=len(kept)))
    plan=schema.QueryPlan('research','strict_recent','topic',queries[0],units,{})
    fused=fusion.weighted_rrf(streams,plan,pool_limit=24,range_from=start,range_to=end)
    results=[]
    for candidate in fused:
        item=next((x for x in candidate.source_items if x.item_id==candidate.item_id
                   and x.source==candidate.source),candidate.source_items[0])
        results.append(dict(title=item.title,url=item.url,date=item.published_at,
          source=item.source,discussion=item.metadata.get('discussion',''),text=item.body[:220],
          engagement=item.engagement,freshness=item.freshness,rrf=round(candidate.rrf_score,6)))
    return dict(engine=VERSION, start=start, end=end, audit=audit, results=results[:12])


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--query',action='append',required=True)
    parser.add_argument('--days',type=int,default=30)
    parser.add_argument('--repo',default='',help='Public GitHub owner/repository')
    parser.add_argument('--sources',help='Comma-separated list of up to four public source IDs')
    parser.add_argument('--feed',choices=tuple(http.FEEDS),default='')
    parser.add_argument('--offline',action='store_true',help='Rank JSON rows from stdin without network')
    args=parser.parse_args()
    try:
        if args.offline:
            payload=sys.stdin.buffer.read(262145)
            if len(payload)>262144:
                raise ValueError('Input exceeds 256 KiB')
            data=json.loads(payload)
            if not isinstance(data,list):
                raise ValueError('Expected a JSON list')
        else:
            data=None
        sources = args.sources.split(',') if args.sources is not None else None
        result=run(args.query,args.days,extra=data,repo=args.repo,feed=args.feed,sources=sources)
    except ValueError as exc:
        parser.error(str(exc))
    sys.stdout.buffer.write((json.dumps(result,ensure_ascii=False)+'\n').encode('utf8'))


if __name__=='__main__':
    main()
