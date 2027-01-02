"""Offline RC regression using the real panel with a simulated Mira bridge."""
from playwright.sync_api import sync_playwright
from smoke import BRIDGE, OUTPUT, UI

SEED = """
for (const [n, fields] of [
  [1,{route:'independent',owner:'other',center:true}],
  [2,{owner:'viewer-test'}],
  [3,{}],
  [4,{route:'linked'}]
]) {
  const id='bdt-1234567890123'+n;
  mockData.set('job.'+id,{id,...fields,kind:'investigate',at:Date.now(),mode:'auto',
    result:{title:'样本 '+n,methods:['reviews'],summary:'离线示例',limits:'仅供演示',usage:'无',
      findings:['第一条','第二条'].map(claim=>({claim,sources:[
        {title:'出处',url:'https://example.org/offline',date:'',note:''}]}))}});
  mockData.set('run.'+id,{phase:'done'});
}
"""


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 370, "height": 800})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(5000)
        page.add_init_script(BRIDGE + SEED)
        page.goto((UI / "panel.html").as_uri(), wait_until="networkidle")
        assert page.locator("#method option").count() == 7
        assert page.is_hidden("#taskNews")
        for filled in (False, True):
            if filled:
                page.click("#example")
                page.locator("#topic").blur()
                assert page.input_value("#topic") and page.is_hidden("#example")
            box = page.locator("#start").bounding_box()
            assert box["y"] + box["height"] <= 800, box
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.evaluate("!calls.length && !window.serviceJob")
        page.screenshot(path=OUTPUT / "start.png")
        page.click("#history")
        page.wait_for_selector(".entry")
        assert page.locator(".entry strong").count() == 2
        assert page.is_hidden("#taskNews")
        page.locator(".entry:has-text('样本 3')").click()
        assert page.inner_text(".findingsTitle") == "2 条发现 · 1 个原文链接"
        assert page.is_visible(".reportActions")
        page.click("#history")
        delete = page.locator(".taskRow:has-text('样本 2') button.text")
        delete.click()
        page.evaluate("mockData.get('job.bdt-12345678901232').owner='other'")
        delete.click()
        page.wait_for_selector("#notice:has-text('无法删除')")
        assert page.evaluate("mockData.has('job.bdt-12345678901232')")
        page.click("#home")
        page.fill("#topic", "演示")
        page.click('[data-live="domestic"]')
        page.click("#start")
        page.wait_for_selector(".stop")
        page.click("#home")
        assert page.evaluate("serviceJob.budget===0.034 && serviceJob.owner==='viewer-test'")
        assert page.is_hidden("#threeSites")
        page.click('[data-route="current"]')
        page.wait_for_selector('[data-state="ready"]')
        page.fill("#topic", "演示")
        page.click('[data-live="true"]')
        page.click("#start")
        page.wait_for_function("calls.length===1")
        assert page.evaluate("""() => {
          const params=calls[0][1], job=mockData.get('job.'+params.id);
          return job.owner==='viewer-test' && !('owner' in params) && job.budget===0.3;
        }""")
        page.click("#home")
        assert page.is_hidden("#budgetRow")
        assert not errors, errors
        browser.close()
        print("PASS: compact start, safe example, owner checks, legacy reports, one-shot budgets")


if __name__ == "__main__":
    run()
