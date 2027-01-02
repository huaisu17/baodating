"""Offline regression test for v1.4.0 report follow-up sub-investigations."""
from playwright.sync_api import sync_playwright
from smoke import BRIDGE, UI

SETUP = """
async () => {
  const pid='bdt-parent0000000001';
  mockData.set('job.'+pid,{id:pid,owner:'viewer-test',kind:'investigate',route:'independent',
    mode:'reviews',days:30,budget:0.3,version:3,center:true,at:Date.now()-60000,
    topic:'这个工具值得付费吗？',
    result:{title:'工具付费价值评估',summary:'高频省时明显，低频建议先用免费方案。',
      limits:'示例样本',usage:'模拟',findings:[
        {claim:'高频用户订阅后省时明显',sources:[{ref:'E1',title:'使用记录',url:'https://example.org/a',sourceType:'experience',stance:'support',date:'2027-01-01',note:'省时'}]},
        {claim:'低频场景免费版已够用',sources:[{ref:'E2',title:'成本对比',url:'https://example.net/b',sourceType:'paper',stance:'counter',date:'2026-12-28',note:'够用'}]}
      ]}});
  mockData.set('run.'+pid,{phase:'done',actualModel:'测试模型',sessionKey:'sess-orig',archived:false});
}
"""


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 370, "height": 860})
        page.set_default_timeout(7000)
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.add_init_script(BRIDGE + "\nObject.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copied=t}}});\n")
        page.goto((UI / "panel.html").as_uri(), wait_until="networkidle")
        page.evaluate(SETUP)
        page.click("#history")
        page.locator(".entry").first.click()
        page.wait_for_selector(".followupBox")
        page.click(".followupBox summary")
        assert "原调查会话内直接追问" in page.inner_text(".followupBox")
        page.select_option('.followupBox select[aria-label="追问范围"]', "1")
        page.select_option('.followupBox select[aria-label="追问方法"]', "verify")
        page.fill('.followupBox textarea', "免费版具体有哪些功能限制？")
        for width in (254, 320, 370, 560):
            page.set_viewport_size({"width": width, "height": 860})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.set_viewport_size({"width": 370, "height": 860})
        page.get_by_text("发起追问调查", exact=True).click()
        page.wait_for_selector(".stop")
        child = page.evaluate("window.serviceJob")
        assert child["parentId"] == "bdt-parent0000000001"
        assert child["focusIndex"] == 1
        assert child["mode"] == "verify"
        assert child["days"] == 0
        assert child["budget"] == 0 and child["route"] == "independent" and not child["publicEngine"]
        # Complete the child report and check parent provenance, combined export, and manual archive.
        page.evaluate("""() => {
          const j=window.serviceJob;
          mockData.set('job.'+j.id,{...j,result:{title:'免费版限制核查',summary:'离线示例',limits:'样本',usage:'仅网页',findings:[]}});
          mockData.set('run.'+j.id,{phase:'done',actualModel:'测试模型',sessionKey:'sess-orig',archived:false,reusedSession:true});
        }""")
        page.wait_for_selector(".parentLink")
        page.wait_for_function("document.querySelector('.parentLink').textContent.includes('工具付费价值评估')")
        page.get_by_text("复制 Markdown", exact=True).click()
        assert "追问自：工具付费价值评估（发现 2）" in page.evaluate("copied")
        page.click(".parentLink")
        page.wait_for_selector(".followupList")
        assert "免费版限制核查" in page.inner_text(".followupList")
        page.get_by_text("汇总复制 Markdown", exact=True).click()
        combined = page.evaluate("copied")
        assert all(s in combined for s in ("工具付费价值评估", "追问 1 · 免费版限制核查", "https://example.net/b"))
        page.get_by_text("调查完毕", exact=True).click()
        page.wait_for_selector("button:has-text('已调查完毕（已归档）')")
        assert "已归档" in page.inner_text(".archiveHint")
        assert "新开独立会话" in page.inner_text(".followupBox")
        assert page.evaluate("window.archived") == "bdt-parent0000000001"
        page.click("#help")
        assert "如何追问细节并汇总导出？" in page.inner_text("#other")
        page.click("#history")
        page.wait_for_selector(".entry:has-text('追问 ·')")
        # Graceful error when background service is unavailable.
        page.locator(".entry:has-text('工具付费价值评估')").click()
        page.evaluate("() => { space.service.call = undefined; }")
        page.fill('.followupBox textarea', "再问一个细节")
        page.get_by_text("发起追问调查", exact=True).click()
        page.wait_for_selector(".followupBox small[role=status]:has-text('复制交接摘要')")
        assert not errors, errors
        browser.close()
        print("PASS: follow-up scope, safe defaults, parent/child links, task badge, widths and fallback")


if __name__ == "__main__":
    run()
