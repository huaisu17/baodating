"""Restricted transport for public, credential-free research sources."""
import json
import re
import time
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ENDPOINTS = {('hn.algolia.com', '/api/v1/search'), ('dev.to', '/api/articles/search'),
             ('dev.to', '/api/articles')}
MAX_BYTES = 3 * 1024 * 1024
REPO = re.compile(r'[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_][A-Za-z0-9_.-]{0,99}')
FEEDS = {'python': 'https://www.python.org/downloads/feed.rss',
         'node': 'https://nodejs.org/en/feed/releases.xml'}
GITHUB = {'releases': 'releases?per_page=30',
          'issues': 'issues?state=all&sort=created&direction=desc&per_page=30'}


def github_url(repo, kind):
    if not REPO.fullmatch(repo) or repo.endswith('.git') or '..' in repo:
        raise ValueError('Expected a public owner/repository')
    return f'https://api.github.com/repos/{repo}/{GITHUB[kind]}'


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def request(method, url, *, timeout, headers=None, deadline_monotonic=None, **kwargs):
    parts = urlsplit(url)
    allowed = (parts.netloc, parts.path) in ENDPOINTS or url in FEEDS.values()
    if parts.netloc == 'api.github.com':
        path = parts.path.split('/')
        if len(path) == 5 and path[1] == 'repos' and path[4] in GITHUB:
            allowed = url == github_url('/'.join(path[2:4]), path[4])
    if method != 'GET' or parts.scheme != 'https' or not allowed:
        raise ValueError('Unsupported endpoint')
    remaining = deadline_monotonic - time.monotonic() if deadline_monotonic else timeout
    if remaining <= 0:
        raise TimeoutError()
    req = Request(url, headers={'User-Agent':'Baodating/1.2', **(headers or {})})
    with build_opener(NoRedirect()).open(req, timeout=min(10, timeout, remaining)) as res:
        body = res.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError('Response too large')
        return body if url in FEEDS.values() else json.loads(body)
