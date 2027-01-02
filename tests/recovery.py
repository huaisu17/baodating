"""Offline regression for partial returns, imports, and owner checks."""
from playwright.sync_api import sync_playwright
from smoke import BRIDGE, OUTPUT, UI

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 370, "height": 800})
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script(BRIDGE + """
    const id='bdt-123456789012345';
    window.testId=id;
    mockData.set('job.'+id,{id,owner:'viewer-test',version:3,mode:'deep',
      topic:'如何评估会议记录？',at:Date.now()-45000,kind:'investigate',budget:0,days:0});
    """)
    page.goto((UI / "panel.html").as_uri(), wait_until="networkidle")
    page.click("#history")
    page.click(".entry")
    page.wait_for_selector(".callbackHint:has-text('回传工具')")
    page.evaluate("""() => rankEvidence({id:testId,rows:[
      {title:'会议记录评估方法',url:'https://example.org/guide',note:'试用前核对发言人和导出格式。'},
      {title:'会议记录评估方法',url:'https://example.org/guide'}],calls:[]},{space})""")
    page.wait_for_selector(".callbackHint:has-text('排序已完成')")
    page.click(".pendingEvidence summary")
    assert page.locator(".entryLine").count() == 1
    page.click(".entryLine .link")
    assert page.evaluate("opened==='https://example.org/guide'")
    page.screenshot(path=OUTPUT / "partial.png", full_page=True)
    page.get_by_text("会话已回答？粘贴导入").click()
    reply = page.get_by_label("会话回答")
    save = page.get_by_text("保存到这条记录")
    assert save.is_disabled()
    reply.fill("x" * 32001)
    assert save.is_disabled()
    reply.fill("参考 [检查清单](https://example.org/ref)\nhttps://example.org/ref\n"
               "https://example.net/report\n[危险](javascript:alert(1)) <img src=x> https://user@example.org/")
    assert page.locator(".importPreview .sourceUrl").count() == 2
    assert page.locator("#other img").count() == 0
    assert page.evaluate("!mockData.get('job.'+testId).result")
    page.click(".importPreview .importedSources summary")
    page.wait_for_timeout(1900)
    assert page.is_visible(".entryLine") and save.is_enabled()
    for width in (260, 370):
        page.set_viewport_size({"width": width, "height": 800})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.screenshot(path=OUTPUT / "preview.png", full_page=True)
    save.click()
    page.wait_for_selector(".reportActions, .actions:has-text('复制 Markdown')")
    assert page.locator(".importedSources .sourceUrl").count() == 2
    assert page.locator(".evidence .entryLine").count() == 1
    assert page.evaluate("!calls.length && mockData.get('job.'+testId).result.imported")
    page.click("#history")
    page.click(".entry")
    page.wait_for_selector(".importedSources")
    assert not errors, errors
    browser.close()
    print("PASS: early hint, partial evidence, deduplicated preview, imported history, no rerun")
