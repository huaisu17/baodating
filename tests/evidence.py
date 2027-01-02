"""Offline evidence report and handoff. Only synthetic placeholder domains are used."""
from playwright.sync_api import sync_playwright
from smoke import BRIDGE, OUTPUT, UI


SAMPLE = """
async () => {
  const id='bdt-evidence110', key='job.'+id;
  mockData.set(key,{id,owner:'viewer-test',kind:'investigate',mode:'reviews',version:3,
    at:Date.parse('2027-01-01T16:00:00Z'),days:30,topic:'会议记录工具的发言人识别效果如何？',
    sourceKey:'private-key',sourceTitle:'不应复制的会话',selection:{model:'private-model'}});
  const pool=await rankEvidence({id,calls:[],rows:[
    {title:'多人会议试用记录',url:'https://example.org/trial',sourceType:'experience',
     note:'三人轮流发言时，记录能正确区分每位发言人。',date:'2027-01-02'},
    {title:'重叠语音测试报告',url:'https://example.net/test',sourceType:'paper',
     note:'两人同时发言时，部分句子被归到同一人名下。',date:'2026-12-27'}
  ]},{space});
  const ref=kind=>pool.ranked.find(s=>s.sourceType===kind).ref;
  const a=ref('experience'),b=ref('paper');
  await deliver({id,methods:['reviews'],title:'多人会议，谁说了什么？',
    summary:'轮流发言时识别较准。遇到抢话，建议回听录音再分派待办。',
    findings:[{claim:'发言人识别在多人讨论中表现稳定',refs:[a,b],supportRefs:[a],counterRefs:[b]}],
    limits:'仅为演示样本，未测试实际产品。',usage:'离线演示，无数据费用。'},{space});
}
"""


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 370, "height": 800})
        page.set_default_timeout(6000)
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.add_init_script(BRIDGE + """
          Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}});
        """)
        page.goto((UI / "panel.html").as_uri(), wait_until="networkidle")
        page.evaluate(SAMPLE)
        page.click("#history")
        page.click(".entry")
        page.wait_for_selector(".side.counter")
        assert "社区实测" in page.inner_text(".side.support")
        assert "论文与报告" in page.inner_text(".side.counter")
        assert page.inner_text(".coverage") == "存在分歧"
        page.click(".quality summary")
        assert "引用日期均在调查时段内" in page.inner_text(".quality")
        assert "与本轮候选一致" in page.inner_text(".quality")
        page.click(".quality summary")
        for width in (254, 320, 370, 560):
            page.set_viewport_size({"width": width, "height": 800})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            left = page.locator(".side.support").bounding_box()
            right = page.locator(".side.counter").bounding_box()
            assert (left["y"] == right["y"]) == (width == 560)
            if width >= 370:
                page.evaluate("window.scrollTo(0,0)")
                page.screenshot(path=OUTPUT / f"evidence-{width}.png", full_page=True)
        page.get_by_text("复制交接摘要",exact=True).click()
        brief = page.evaluate("copied")
        assert all(s in brief for s in ("https://example.net/test","反例","支持","演示样本"))
        assert all(s not in brief for s in ("private-key","private-model","不应复制的会话"))
        page.get_by_text("复制 Markdown",exact=True).click()
        assert "社区实测" in page.evaluate("copied")
        assert page.evaluate("!calls.length && !window.serviceJob")
        checks = page.evaluate("""() => {
          const job=structuredClone(mockData.get('job.bdt-evidence110'));
          const f=job.result.findings[0];
          f.sources[0].date='2026-12-03';
          f.sources[1].date='';
          f.sources.push({...f.sources[0],ref:'E99'});
          job.result.findings.push({claim:'旧记录',sources:[{...f.sources[1],stance:undefined}]});
          const audit=inspectReport(job);
          return [audit.checks.join(' '),audit.findings[1].label,handoff(job,audit,'演示')];
        }""")
        for label in ("超出调查时段","未标立场","重复引用","编号无效","缺少可核对"):
            assert label in checks[0], checks
        assert checks[1] == "未标立场"
        assert checks[2].count("https://example.net/test") == 1
        assert not errors, errors
        browser.close()
        print("PASS: roles, citation audit, two-column and stacked layouts, privacy and copy")


if __name__ == "__main__":
    run()
