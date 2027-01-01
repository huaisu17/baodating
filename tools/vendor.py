"""Reproduce the reviewed last30days subset from a pinned source archive."""
import hashlib
import sys
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1] / 'skills/bdt-recent'
LIB = ROOT / 'scripts/l30'
VERSION = '5.1.2'
COMMIT = 'd95277f2d684b4004383158cd71772e82dfd5cdb'
FILES = '__init__ dates query relevance cjk reddit_refs entity_extract fusion schema signals dedupe'.split()


def vendor(archive):
    if archive.comment.decode() != COMMIT:
        raise ValueError('Unexpected upstream revision')
    LIB.mkdir(parents=True, exist_ok=True)
    prefix = f'last30days-skill-{VERSION}/'
    checks = []
    def read(name):
        raw = archive.read(prefix + name)
        checks.append(hashlib.sha256(raw).hexdigest() + '  ' + name)
        return raw

    (ROOT/'LICENSE.last30days').write_bytes(read('LICENSE'))
    for name in FILES + ['devto', 'hackernews', 'rerank', 'health']:
        raw = read('skills/last30days/scripts/lib/'+name+'.py')
        lines = raw.splitlines(keepends=True)
        if name == 'health':
            raw = b''.join(lines[25:54])
        if name == 'rerank':
            raw = b'import re\n\n' + b''.join(lines[158:172] + lines[1158:1175])
        if name == 'hackernews':
            raw = b''.join(lines[:358])
        if name == 'devto':
            raw = b''.join(lines[:308])
        (LIB/(name+'.py')).write_bytes(raw)
    (ROOT/'upstream.sha256').write_text('\n'.join(checks)+'\n', encoding='utf8', newline='\n')


if __name__ == '__main__':
    with ZipFile(sys.argv[1]) as z:
        vendor(z)
