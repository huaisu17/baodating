"""Deterministic tests for the actual vendored last30days code paths."""
import sys
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'skills/bdt-recent/scripts'))
import research
from l30 import http

TODAY = date(2026, 9, 30)
ITEM = dict(title='Python 3.15 release',url='https://example.org/python',
            date='2026-09-01',engagement={'comments':26})


class ResearchTest(unittest.TestCase):
    def test_optional_streams(self):
        repo='python/cpython'
        root='https://github.com/'+repo+'/'
        day='2026-08-31T16:01:00Z'
        responses={
            http.github_url(repo,'issues'):[
                dict(title='Python issue',html_url=root+'issues/3',created_at=day),
                dict(title='PR',html_url=root+'issues/4',created_at=day,pull_request={})],
            http.github_url(repo,'releases'):[
                dict(tag_name='v3.15',html_url=root+'releases/tag/v3.15',published_at=day,prerelease=True),
                dict(tag_name='v3.15.1',html_url=root+'releases/tag/v3.15.1',published_at=day,prerelease=True),
                dict(name='draft',html_url=root+'releases/1',published_at=day,draft=True)],
            http.FEEDS['python']:b'''<rss><channel><item><title>Python 3.16</title>
                <link>https://www.python.org/downloads/release/python-3160/</link>
                <pubDate>Wed, 30 Sep 2026 12:00:00 GMT</pubDate></item>
                <item><link>https://www.python.org.example.com/</link></item></channel></rss>'''
        }
        def fetch(source, query, start, end):
            if source in research.SOURCES:
                return [],'ok'
            return research.collect(source,query,start,end)
        with patch('l30.http.request',side_effect=lambda method,url,**kw:responses[url]) as request:
            out=research.run(['Python','CPython','Python'],today=TODAY,repo=repo,feed='python',fetch=fetch)
        self.assertEqual(request.call_count,3)
        self.assertEqual(len(out['audit']),7)
        self.assertEqual([a['received'] for a in out['audit'][-3:]],[2,1,1])
        self.assertEqual(sum(r['source']=='releases' for r in out['results']),2)
        self.assertEqual({r['source'] for r in out['results']},{'issues','releases','rss'})
        self.assertIn('预发布',next(r['title'] for r in out['results'] if r['source']=='releases'))

    def test_optional_boundaries(self):
        with patch('l30.http.build_opener',side_effect=AssertionError('unexpected network')):
            for repo in ['a/b/../c','a/b.git','https://github.com/o/r','a/b?key=x','a/@b','x/..']:
                with self.assertRaises(ValueError):
                    research.run(['Python'],repo=repo)
            with self.assertRaises(ValueError):
                research.run(['Python'],feed='https://example.org/feed')
            with self.assertRaises(ValueError):
                research.run(['Python'],repo='org/repo',extra=[])
            for url in [http.FEEDS['node']+'?q=1',http.github_url('org/repo','issues')+'&token=1',
                        'https://api.github.com/repos/org/repo/users']:
                with self.assertRaises(ValueError):
                    http.request('GET',url,timeout=1)
        with patch('l30.http.request',return_value=b'<!DOCTYPE rss><rss><channel/></rss>'):
            self.assertEqual(research.collect('rss','node',None,None),([], 'error:ValueError'))

    def test_window_dedup_and_protocol(self):
        rows = [ITEM, {**ITEM,'url':'https://example.org/python?utm_source=site'},
                {**ITEM,'date':'2026-10-01'}, {**ITEM,'date':'2026-08-31'},
                {**ITEM,'date':''}, {**ITEM,'url':'javascript:alert(1)'}]
        with patch('l30.http.request', side_effect=AssertionError('unexpected network')):
            out=research.run(['Python'],today=TODAY,extra=rows)
        self.assertEqual(out['start'],'2026-09-01')
        self.assertEqual(out['audit'][0]['in_window'],2)
        self.assertEqual(len(out['results']),1)
        self.assertGreater(out['results'][0]['rrf'],0)

    def test_fusion(self):
        def fetch(source,query,*_):
            return [{**ITEM,'id':source}], 'ok'
        out=research.run(['Python','Python 3.15'],today=TODAY,fetch=fetch)
        self.assertEqual(len(out['audit']),4)
        self.assertEqual(len(out['results']),1)
        self.assertGreater(out['results'][0]['rrf'],0.02)

    def test_source_error(self):
        with patch('l30.http.request',side_effect=TimeoutError()):
            out=research.run(['Python'],today=TODAY)
        self.assertFalse(out['results'])
        self.assertTrue(all(x['status'].startswith('error') for x in out['audit']))

    def test_single_day(self):
        now={**ITEM,'date':TODAY.isoformat()}
        out=research.run(['Python'],1,today=TODAY,extra=[now,ITEM])
        self.assertEqual(out['results'][0]['freshness'],100)
        self.assertEqual(out['start'],out['end'])

    def test_chinese(self):
        row={**ITEM,'title':'大模型推理性能提升'}
        self.assertEqual(len(research.run(['大模型'],today=TODAY,extra=[row])['results']),1)

    def test_invalid_arguments(self):
        for q in ['', 'a; echo', '$(whoami)', 'A'*91]:
            with self.assertRaises(ValueError):
                research.run([q],extra=[])
        for url in ('file:///tmp/a','https://someone@dev.to/api/articles','https://dev.to/elsewhere'):
            with self.assertRaises(ValueError):
                http.request('GET',url,timeout=1)


if __name__ == '__main__':
    unittest.main()
