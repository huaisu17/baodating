"""Restricted transport for public, credential-free research sources."""
import json
import re
import time
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit, parse_qs
from urllib.request import HTTPRedirectHandler, Request, build_opener

ENDPOINTS = {('hn.algolia.com', '/api/v1/search'), ('dev.to', '/api/articles/search'),
             ('dev.to', '/api/articles')}
MAX_BYTES = 3 * 1024 * 1024
REPO = re.compile(r'[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_][A-Za-z0-9_.-]{0,99}')
FEEDS = {'python': 'https://www.python.org/downloads/feed.rss',
         'node': 'https://nodejs.org/en/feed/releases.xml'}
TOPICS = {
    'v2ex': 'https://www.v2ex.com/index.xml',
    'sspai': 'https://sspai.com/feed',
    'ithome': 'https://www.ithome.com/rss/',
    'oschina': 'https://www.oschina.net/news/rss',
    'openai': 'https://openai.com/news/rss.xml',
    'huggingface': 'https://huggingface.co/blog/feed.xml',
    'changelog': 'https://blog.github.com/changelog/feed/',
    'weekly': 'https://www.ruanyifeng.com/blog/atom.xml',
}
CROSSREF = 'https://api.crossref.org/works'
XML_URLS = frozenset((*FEEDS.values(), *TOPICS.values()))
GITHUB = {'releases': 'releases?per_page=30',
          'issues': 'issues?state=all&sort=created&direction=desc&per_page=30'}


def github_url(repo, kind):
    if not REPO.fullmatch(repo) or repo.endswith('.git') or '..' in repo:
        raise ValueError('Expected a public owner/repository')
    return f'https://api.github.com/repos/{repo}/{GITHUB[kind]}'


def crossref_url(query, start, end):
    if (not re.fullmatch(r'[\w .+#-]{1,90}', query)
            or not all(re.fullmatch(r'\d{4}-\d{2}-\d{2}', d) for d in (start, end))):
        raise ValueError('Invalid publication search')
    return CROSSREF + '?' + urlencode({
        'query.title': query, 'rows': 20, 'select': 'title,URL,published',
        'filter': f'from-pub-date:{start},until-pub-date:{end}'})


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def request(method, url, *, timeout, headers=None, deadline_monotonic=None, **kwargs):
    parts = urlsplit(url)
    allowed = (parts.netloc, parts.path) in ENDPOINTS or url in XML_URLS
    if url.startswith(CROSSREF+'?'):
        params = parse_qs(parts.query, max_num_fields=4)
        dates = re.fullmatch(r'from-pub-date:([\d-]+),until-pub-date:([\d-]+)', params.get('filter', [''])[0])
        allowed = dates and url == crossref_url(params.get('query.title', [''])[0], *dates.groups())
    if parts.netloc == 'api.github.com':
        path = parts.path.split('/')
        if len(path) == 5 and path[1] == 'repos' and path[4] in GITHUB:
            allowed = url == github_url('/'.join(path[2:4]), path[4])
    if method != 'GET' or parts.scheme != 'https' or not allowed:
        raise ValueError('Unsupported endpoint')
    remaining = deadline_monotonic - time.monotonic() if deadline_monotonic else timeout
    if remaining <= 0:
        raise TimeoutError()
    req = Request(url, headers={'User-Agent':'Baodating/1.3', **(headers or {})})
    with build_opener(NoRedirect()).open(req, timeout=min(10, timeout, remaining)) as res:
        body = res.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError('Response too large')
        return body if url in XML_URLS else json.loads(body)
