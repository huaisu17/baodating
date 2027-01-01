"""Strategy editor, queue snapshots, direct prompts and report views in offline Edge."""
from playwright.sync_api import sync_playwright
from smoke import BRIDGE, OUTPUT, UI


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 360, "height": 800})
        page.set_default_timeout(7000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(BRIDGE + """
          if(location.protocol==='file:'&&sessionStorage.templates)
            mockData.set('strategies.v8',JSON.parse(sessionStorage.templates));
          Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copied=t}}});
        """)
        page.goto((UI / "panel.html").as_uri())
        page.fill("#topic", "AI 会议记录工具有哪些常见的用户痛点？")
        page.click('[data-live="domestic"]')
        page.click("#strategyBox summary")
        assert page.is_disabled("#also")
        page.select_option("#templateChoice", "p0")
        assert page.is_hidden("#threeSites")
        assert page.input_value("#also") == "needs"
        assert page.input_value("#priority") == "zhihu"
        assert page.input_value("#days") == "90"
        assert page.is_checked("#counter")
        page.fill("#templateName", "产品口碑调研")
        page.click("#saveTemplate")
        page.wait_for_selector("#strategyFeedback:has-text('已保存')")
        page.evaluate("window.scrollTo(0,0)")
        page.screenshot(path=OUTPUT / "strategy.png", full_page=True)
        for width in [254, 280, 350, 540]:
            page.set_viewport_size({"width": width, "height": 800})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.set_viewport_size({"width": 360, "height": 800})
        page.fill("#focusNote", "只看一线团队反馈")
        page.click("#saveTemplate")
        assert "覆盖" in page.inner_text("#strategyFeedback")
        page.click("#saveTemplate")
        page.wait_for_selector("#strategyFeedback:has-text('已保存')")
        saved = page.evaluate("mockData.get('strategies.v8').items")
        assert len(saved) == 1 and saved[0]["strategy"]["focus"] == "只看一线团队反馈"
        assert set(saved[0]) == {"name", "mode", "days", "strategy", "publicEngine", "counter"}
        page.evaluate("sessionStorage.templates=JSON.stringify(mockData.get('strategies.v8'))")
        page.reload()
        page.fill("#topic", "AI 会议记录")
        page.click("#strategyBox summary")
        page.select_option("#templateChoice", "u0")
        page.click("#start")
        page.wait_for_selector(".stop")
        assert page.evaluate("serviceJob.strategy.priority==='zhihu'&&serviceJob.budget===0")
        page.click("#home")
        page.click("#deleteTemplate")
        page.click("#deleteTemplate")
        page.wait_for_selector("#strategyFeedback:has-text('已删除')")
        page.click("#resetStrategy")
        assert page.evaluate("mockData.get('strategies.v8').items.length===0")
        page.evaluate("""async()=>{
          const id=serviceJob.id;
          await rankEvidence({id,rows:[{title:'会议记录使用体验',url:'https://www.zhihu.com/question/7/answer/8',
            date:new Date().toISOString().slice(0,10),note:'离线示例'}],calls:[]},{space});
          await deliver({id,methods:['reviews','needs'],title:'会议记录体验',summary:'仅用于展示布局',
            limits:'单条样本',usage:'仅网页',findings:[{claim:'团队关心说话人识别',refs:['E1']}]},{space});
          mockData.set('run.'+id,{phase:'done'});
        }""")
        page.click("#history")
        page.locator(".entry").first.click()
        page.wait_for_selector(".evidence[open]")
        assert "匹配来源加 5 分" in page.inner_text(".evidence")
        page.get_by_text("复制 Markdown", exact=True).click()
        assert page.evaluate("copied.indexOf('证据明细')<copied.indexOf('仅用于展示布局')")
        page.evaluate("window.scrollTo(0,0)")
        page.screenshot(path=OUTPUT / "evidence-first.png", full_page=True)
        page.get_by_text("再查一次", exact=True).click()
        assert page.input_value("#focusNote") == "只看一线团队反馈"
        page.click('[data-route="current"]')
        page.wait_for_selector('[data-state="ready"]')
        assert not page.input_value("#focusNote")
        page.fill("#topic", "AI 会议记录")
        page.select_option("#templateChoice", "p2")
        page.click("#start")
        assert page.evaluate("calls[0][0]==='investigate0'&&calls[0][1].strategy.layout==='brief'")
        page.evaluate("""() => respond(0,{methods:['compare','reviews'],title:'竞品速览',summary:'展示样例',
          limits:'单条样本',usage:'仅网页',findings:[{claim:'比较使用成本',
            sources:[{title:'会议记录示例',url:'https://example.org/',note:'测试'}]}]})""")
        page.wait_for_selector(".briefSources")
        assert page.is_hidden(".briefSources .link")
        page.click(".briefSources summary")
        assert page.is_visible(".briefSources .link")
        page.get_by_text("复制 Markdown", exact=True).click()
        assert page.evaluate("copied.includes('结论速览')&&copied.includes('https://example.org/')")
        assert not errors, errors
        browser.close()
        print("PASS: templates, storage, isolation, snapshots, direct session, layout and Markdown")


if __name__ == "__main__":
    run()
