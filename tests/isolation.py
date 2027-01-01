"""Offline regression tests for v0.6 session boundaries, receipts and preferences."""
from playwright.sync_api import sync_playwright
from smoke import BRIDGE, UI, OUTPUT


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 350, "height": 820})
        page.set_default_timeout(6500)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script(BRIDGE + """
          if (location.protocol==='file:' && sessionStorage.saved)
            for (const [k,v] of JSON.parse(sessionStorage.saved)) mockData.set(k,v);
        """)
        page.goto((UI / "panel.html").as_uri())
        page.fill("#topic", "独立草稿")
        page.click('[data-route="linked"]')
        page.wait_for_function("document.querySelector('#sourceKey').value==='example-src'")
        assert not page.input_value("#topic")
        page.fill("#topic", "AI 会议记录工具的用户最常抱怨什么？")
        page.select_option("#depth", "5")
        page.click('[data-live="domestic"]')
        page.select_option("#sourceKey", "test-run")
        assert not page.input_value("#topic")
        assert page.input_value("#depth") == "1"
        assert page.is_hidden("#threeSites")
        page.fill("#topic", "另一个会话的草稿")
        page.select_option("#depth", "3")
        page.click("#useFocus")
        assert page.input_value("#topic").startswith("AI")
        assert page.input_value("#depth") == "5"
        page.click("#modelBox summary")
        page.select_option("#agentChoice", "codex")
        page.select_option("#effortChoice", "high")
        page.click("#modelBox summary")
        page.wait_for_timeout(100)
        page.click("#modelBox summary")
        page.check("#temporary")
        page.select_option("#effortChoice", "low")
        assert page.evaluate("mockData.get('settings.model').effort") == "high"
        page.click("#start")
        page.wait_for_selector(".stop")
        assert page.evaluate("serviceJob.selection.effort==='low' && serviceJob.depth===5")
        page.evaluate("""() => {
          const job=window.serviceJob;
          mockData.set('job.'+job.id,{...job,result:{title:'用户反馈',summary:'离线示例',
            findings:[],usage:'仅网页',limits:'仅供验证'}});
        }""")
        page.wait_for_selector(".receipt summary:has-text('等待后台回执')")
        page.click(".receipt summary")
        assert "实际模型 · 未回传" in page.inner_text(".receipt")
        page.evaluate("""() => mockData.set('run.'+serviceJob.id,{phase:'done',actualModel:'测试模型 B',
            actualEffort:'high',elapsedMs:8200,contextCount:2}) && true""")
        page.wait_for_selector(".receipt summary:has-text('测试模型 B')")
        receipt = page.inner_text(".receipt")
        for field in ["测试模型 A · 低", "实际模型 · 测试模型 B", "实际 2 条", "8.2 秒"]:
            assert field in receipt, receipt
        page.screenshot(path=OUTPUT / "receipt.png", full_page=True)
        page.click("#home")
        assert "高" in page.inner_text("#modelSummary")
        assert not page.is_checked("#temporary")
        page.select_option("#sourceKey", "test-run")
        page.click("#history")
        page.locator(".entry").first.click()
        page.click(".receipt summary")
        assert page.inner_text(".receipt") == receipt
        page.get_by_text("再查一次", exact=True).click()
        page.wait_for_selector("button:has-text('回到原关联会话')")
        page.screenshot(path=OUTPUT / "destination.png", full_page=True)
        page.click("button:has-text('使用当前选择')")
        assert page.input_value("#topic") == "另一个会话的草稿"
        page.click("button:has-text('保留草稿')")
        assert page.input_value("#depth") == "3"
        page.click("#history")
        page.locator(".entry").first.click()
        page.get_by_text("找反例", exact=True).click()
        page.click("button:has-text('回到原关联会话')")
        assert page.input_value("#sourceKey") == "example-src"
        assert page.input_value("#depth") == "5"
        assert page.is_checked("#counter")
        page.select_option("#sourceKey", "test-run")
        assert not page.is_checked("#counter")
        assert page.input_value("#topic") == "另一个会话的草稿"
        page.click("#clearDraft")
        assert page.input_value("#depth") == "1"
        page.evaluate("sessionStorage.setItem('saved',JSON.stringify([...mockData]))")
        page.reload()
        page.wait_for_function("document.querySelector('#topic').value==='独立草稿'")
        page.click('[data-route="linked"]')
        page.wait_for_function("document.querySelector('#depth').value==='5'")
        assert page.input_value("#topic").startswith("AI")
        page.select_option("#sourceKey", "test-run")
        assert not page.input_value("#topic")
        page.click("#help")
        page.click("#healthCheck")
        assert "待实际任务验证" in page.inner_text(".receipt")
        assert not page.evaluate("window.serviceJob || calls.length")
        page.screenshot(path=OUTPUT / "health.png", full_page=True)
        page.click("#home")
        page.evaluate("window.hostVersion='0.5.0'")
        page.click("#refresh")
        page.wait_for_selector("#sessionHint:has-text('版本不一致')")
        assert page.is_disabled("#start")
        assert not errors, errors
        browser.close()
        print("PASS: drafts, source confirmation, late receipts, temporary models, diagnostics, stale service")


if __name__ == "__main__":
    run()
