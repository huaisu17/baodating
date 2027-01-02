"""One public page per chosen stream. No redirects, keys or arbitrary feeds."""
import re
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
    url = http.FEEDS[feed]
    data = http.request('GET', url, timeout=8).decode('utf-8-sig')
    if re.search(r'<!DOCTYPE|<!ENTITY', data, re.I):
        raise ValueError('Unexpected XML declaration')
    channel = ElementTree.fromstring(data).find('channel')
    if channel is None:
        raise ValueError('Expected RSS channel')
    rows = []
    for item in channel.findall('item')[:30]:
        link = (item.findtext('link') or '').strip()
        if not link.startswith('https://' + urlsplit(url).netloc + '/'):
            continue
        rows.append(dict(title=item.findtext('title'), url=link,
                         date=published(item.findtext('pubDate'), rss=True)))
    return rows
