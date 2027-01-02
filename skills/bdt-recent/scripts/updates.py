"""One public page per chosen stream. No redirects, keys or arbitrary feeds."""
import re
from html import unescape
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit
from xml.etree import ElementTree

from l30 import http

UTC8 = timezone(timedelta(hours=8))


def published(value, rss=False):
    try:
        when = parsedate_to_datetime(value) if rss else datetime.fromisoformat(value.replace('Z', '+00:00'))
        return when.astimezone(UTC8).date().isoformat() if when.tzinfo else ''
    except (AttributeError, TypeError, ValueError, OverflowError):
        return ''


def github(repo, kind):
    payload = http.request('GET', http.github_url(repo, kind), timeout=8)
    if not isinstance(payload, list):
        raise ValueError('Unexpected GitHub response')
    rows = []
    for entry in payload[:30]:
        if not isinstance(entry, dict) or 'pull_request' in entry or entry.get('draft'):
            continue
        url = entry.get('html_url') or ''
        if not url.lower().startswith(f'https://github.com/{repo}/{kind}/'.lower()):
            continue
        release = kind == 'releases'
        title = (entry.get('name') or entry.get('tag_name')) if release else entry.get('title')
        if not title:
            continue
        prefix = ('预发布' if entry.get('prerelease') else '发布') if release else 'Issue'
        rows.append(dict(title=f'{repo} · {prefix} · {title}', url=url,
                         date=published(entry.get('published_at' if release else 'created_at')),
                         text=(entry.get('body') or '')[:480],
                         engagement={'comments': entry.get('comments', 0)}))
    return rows


def rss(feed):
    url = http.FEEDS.get(feed) or http.TOPICS[feed]
    data = http.request('GET', url, timeout=8).decode('utf-8-sig')
    if re.search(r'<!DOCTYPE|<!ENTITY', data, re.I):
        raise ValueError('Unexpected XML declaration')
    root = ElementTree.fromstring(data)
    atom = root.tag == '{http://www.w3.org/2005/Atom}feed'
    if atom:
        entries = root.findall('{*}entry')
    else:
        channel = root.find('channel')
        if channel is None:
            raise ValueError('Expected RSS or Atom')
        entries = channel.findall('item')
    rows = []
    hosts = {urlsplit(url).netloc}
    if feed == 'changelog':
        hosts.add('github.blog')
    for item in entries[:30 if feed in http.FEEDS else 60]:
        if atom:
            link = next((e.get('href','') for e in item.findall('{*}link')
                         if e.get('rel','alternate') == 'alternate'), '')
            day = published(item.findtext('{*}published'))
            summary = item.findtext('{*}summary') or item.findtext('{*}content')
        else:
            link = item.findtext('link') or ''
            day = published(item.findtext('pubDate'), rss=True)
            summary = item.findtext('description')
        link = link.strip()
        if feed == 'weekly' and link.startswith('http://www.ruanyifeng.com/'):
            link = 'https://' + link[7:]
        if not any(link.startswith('https://' + host + '/') for host in hosts):
            continue
        if feed == 'v2ex':
            link = link.partition('#')[0]
        snippet = unescape(re.sub(r'<[^>]*>', ' ', (summary or '')[:3000]))
        snippet = re.sub(r'https?://\S+', ' ', snippet)
        rows.append(dict(title=item.findtext('{*}title'), url=link, date=day,
                         text=' '.join(snippet.split())[:360]))
    if entries and not rows:
        raise ValueError('No recognized article links')
    return rows


def crossref(query, start, end):
    data = http.request('GET', http.crossref_url(query, start, end), timeout=8)
    items = data['message']['items']
    if not isinstance(items, list):
        raise ValueError('Invalid Crossref response')
    rows = []
    for item in items[:20]:
        try:
            url = item['URL']
            parts = item['published']['date-parts'][0]
            # A year or month alone cannot establish inclusion in the requested window.
            if len(parts) == 3 and url.startswith('https://doi.org/'):
                rows.append(dict(title=item['title'][0], url=url,
                                 date=datetime(*parts).date().isoformat()))
        except (KeyError, IndexError, ValueError, TypeError, AttributeError, OverflowError):
            continue
    return rows
