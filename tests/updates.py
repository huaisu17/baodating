"""Check opt-in sources, quiet reviews and offline HTML sharing with a mock Mira bridge."""
from playwright.sync_api import sync_playwright
from evidence import SAMPLE
from smoke import BRIDGE, OUTPUT, UI


def test_sources(page):
    page.fill('#topic','VS Code 最近发布了哪些新功能？')
    assert page.is_hidden('#publicSources')
    page.check('#engine')
    page.fill('#publicRepo','https://github.com/example/test')
    page.click('#start')
    assert page.evaluate("!window.serviceJob && !calls.length")
    page.fill('#publicRepo','microsoft/vscode')
    page.select_option('#releaseFeed','node')
    for width in (254,370):
        page.set_viewport_size({'width':width,'height':800})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.evaluate('window.scrollTo(0,0)')
    page.screenshot(path=OUTPUT/'public-sources.png',full_page=True)
    page.click('#start')
    page.wait_for_function('!!window.serviceJob')
    assert page.evaluate("""serviceJob.publicEngine && serviceJob.mode==='recent' && serviceJob.feed==='node'
                          && serviceJob.repo==='microsoft/vscode' && serviceJob.budget===0""")
    page.click('#home')
    assert not page.input_value('#publicRepo') and not page.input_value('#releaseFeed')


def test_reviews(page):
    page.evaluate(SAMPLE)
    page.evaluate("""async () => {
      const base=mockData.get('job.bdt-evidence110');
      const review=(id,automatic=true,phase='done')=>{
        const item={...structuredClone(base),id,baseline:base.id,watchId:'watch',automatic,route:'independent',center:true};
        mockData.set('job.'+id,item);
        mockData.set('run.'+id,{phase,startedAt:Date.now()});
        return item.result.findings[0].sources[0];
      };
      review('same');
      review('manual',false);
      review('flip').stance='counter';
      review('stale').date='2020-01-01';
      review('running',true,'running');
      await refreshTasks(true);
    }""")
    assert page.evaluate("taskRecords.get('same').label==='结论与引用未变'")
    assert page.evaluate("!unread.has('running') && !unread.has('same') && ['manual','flip','stale'].every(id=>unread.has(id))")
    page.evaluate("async()=>{mockData.set('run.running',{phase:'done'});await refreshTasks(true)}")
    assert page.evaluate("!unread.has('running')")


def test_export(page):
    page.evaluate("openJob(mockData.get('job.bdt-evidence110'))")
    page.get_by_text('导出 HTML 简报',exact=True).click()
    with page.expect_download() as download:
        page.get_by_text('下载 HTML',exact=True).click()
    html=download.value.path().read_text(encoding='utf8')
    assert 'Content-Security-Policy' in html and "default-src 'none'" in html
    assert all(t not in html for t in ('private-key','private-model','不应复制的会话','<script','bdt-evidence110'))
    assert all(t in html for t in ('支持','反例与质疑','https://example.net/test','https://example.org/trial'))
    doc=page.context.new_page()
    saved=download.value.path().with_suffix('.html')
    download.value.save_as(saved)
    doc.goto(saved.as_uri())
    assert doc.locator('a').count()==2
    for width in (370,880):
        doc.set_viewport_size({'width':width,'height':720})
        assert doc.evaluate('document.documentElement.scrollWidth<=innerWidth')
        doc.screenshot(path=OUTPUT/f'brief-{width}.png',full_page=True)
    doc.close()
    page.get_by_text('附上可分享的原文链接').uncheck()
    page.get_by_text('复制 HTML 源码',exact=True).click()
    assert 'https://' not in page.evaluate('copied')
    unsafe=page.evaluate("""()=>{
      const job=structuredClone(mockData.get('job.bdt-evidence110'));
      const r=job.result;
      r.title='</title><script>alert(1)</script>';
      r.summary='<img src=x> https://test.example/?token=hidden';
      delete r.pool;
      r.findings[0].sources[0].url='https://example.org/a?access_token=hidden';
      r.findings[0].sources[1].url='https://user:pass@example.org/test';
      return reportHtml(job,inspectReport(job),'',true);
    }""")
    assert '&lt;script&gt;' in unsafe
    assert all(t not in unsafe for t in ('hidden','<img','<script','user:pass','href='))


if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='msedge',headless=True)
        page=browser.new_context(viewport={'width':370,'height':800}).new_page()
        page.set_default_timeout(5000)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.add_init_script(BRIDGE+"""
          Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}});
        """)
        page.goto((UI/'panel.html').as_uri(),wait_until='networkidle')
        test_sources(page)
        page.reload(wait_until='networkidle')
        test_reviews(page)
        test_export(page)
        assert not errors,errors
        browser.close()
        print('PASS: optional sources, automatic review notifications and portable HTML')
