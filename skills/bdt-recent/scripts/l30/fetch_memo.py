"""One call per query, no persistent cache."""
def fetch_once(key, fetch, **kwargs):
    return fetch()
