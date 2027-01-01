"""Restricted transport for the two public last30days search adapters."""
import json
import time
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

ENDPOINTS = {('hn.algolia.com', '/api/v1/search'), ('dev.to', '/api/articles/search'),
             ('dev.to', '/api/articles')}
MAX_BYTES = 3 * 1024 * 1024


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def request(method, url, *, timeout, headers=None, deadline_monotonic=None, **kwargs):
    parts = urlsplit(url)
    if method != 'GET' or parts.scheme != 'https' or (parts.netloc, parts.path) not in ENDPOINTS:
        raise ValueError('Unsupported endpoint')
    remaining = deadline_monotonic - time.monotonic() if deadline_monotonic else timeout
    if remaining <= 0:
        raise TimeoutError()
    req = Request(url, headers={'User-Agent':'Baodating/0.2', **(headers or {})})
    with build_opener(NoRedirect()).open(req, timeout=min(10, timeout, remaining)) as res:
        body = res.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError('Response too large')
        return json.loads(body)
