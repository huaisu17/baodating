"""Run in headless Edge with an in-memory Mira bridge. No network or model requests."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "pro.mira" / "ui"
OUTPUT = ROOT.parent / "baodating-checks"
OUTPUT.mkdir(exist_ok=True)
BRIDGE = """
const data=new Map();
window.calls=[];
window.connected=true;
window.target={title:'AI 调研工具的使用反馈',agent:'Codex',sessionKey:'session-test-01234567'};
window.space={
  storage:{
    get:async k=>({value:data.get(k)}),set:async(k,v)=>data.set(k,v),
    remove:async k=>data.delete(k),keys:async()=>[...data.keys()]},
  session:{bound:()=>connected,info:async()=>target,send:async(kind,json)=>calls.push([kind,JSON.parse(json)])},
  ui:{openExternal:async url=>window.opened=url}
};
""" + (UI.parent / "functions.js").read_text(encoding="utf8").replace("export ", "") + """
window.respond=async (index,args)=>deliver({id:calls[index][1].id,...args},{space});
"""


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 370, "height": 790})
        page.set_default_timeout(6000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script(BRIDGE)
        page.goto((UI / "panel.html").as_uri())
        page.wait_for_load_state("networkidle")
        assert page.locator("#sessionTitle").inner_text() == "AI 调研工具的使用反馈"
        assert "无需个人 Plus" in page.locator("#cost").inner_text()
        page.screenshot(path=OUTPUT / "home.png", full_page=True)
        page.click("#sessionDetail")
        assert "Codex" in page.locator("#sessionHint").inner_text()
        assert "01234567" in page.locator("#sessionHint").inner_text()
        page.click("#sessionDetail")
        page.evaluate("connected=false")
        page.click("#refresh")
        page.wait_for_selector('[data-state="offline"]')
        assert page.is_disabled("#start") and page.is_disabled("#suggest")
        page.screenshot(path=OUTPUT / "offline.png", full_page=True)
        page.evaluate("connected=true; target.title='很长的会话名称'.repeat(12)")
        page.click("#refresh")
        page.wait_for_selector('[data-state="ready"]')
        for width in [254, 280, 320, 380, 550]:
            page.set_viewport_size({"width": width, "height": 780})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.set_viewport_size({"width": 350, "height": 790})
        page.fill("#topic","测试问题")
        page.evaluate("target={title:'会议记录工具选型',agent:'Codex',sessionKey:'new-session'}")
        page.evaluate("document.getElementById('start').click()")
        page.wait_for_selector("#feedback:has-text('会话已切换')")
        assert not page.evaluate("calls.length")
        assert page.locator("#sessionTitle").inner_text() == "会议记录工具选型"
        assert page.input_value("#topic") == "测试问题"
        page.fill("#topic","")
        page.click("#start")
        assert not page.evaluate("calls.length")
        page.click("#suggest")
        page.evaluate("respond(0,{topics:['怎样挑选一款会议记录工具？','其他选题']})")
        page.locator("#topics button").first.click()
        page.click('[data-mode="recent"]')
        page.click('[data-live="true"]')
        page.screenshot(path=OUTPUT / "live.png", full_page=True)
        page.click("#start")
        page.wait_for_selector("#other h1")
        job = page.evaluate("calls[1][1]")
        assert page.evaluate("calls[1][0]") == "investigate30"
        assert (job["budget"], job["mode"], job["days"]) == (0.3, "recent", 30)
        assert job["topic"].startswith("怎样")
        page.click("#home")
        page.click('[data-live="false"]')
        page.click("#start")
        page.wait_for_selector("#other h1")
        assert page.evaluate("calls[2][1].budget") == 0
        assert page.evaluate("calls[2][0]") == "investigate0"
        report = {"title": "会议记录工具 · 测试样本", "summary": "先用一段多人对话测试说话人区分，再比较导出格式。",
                  "usage": "模拟数据，未联网", "limits": "仅用于界面测试。",
                  "findings": [{"claim": "第一步先验证转写准确度。", "sources": [
                      {"title": "示例原文", "url": "https://example.com/", "note": "多人会议样本", "date": "测试"}]}]}
        page.evaluate("r=>respond(1,r)", report)
        page.wait_for_timeout(1950)
        assert page.locator("#other h1").inner_text() == "正在调查"
        page.evaluate("r=>respond(2,r)", report)
        page.wait_for_selector(".link")
        page.screenshot(path=OUTPUT / "result.png", full_page=True)
        page.click(".link")
        assert page.evaluate("window.opened") == "https://example.com/"
        page.get_by_text("找反例", exact=True).click()
        assert page.is_checked("#counter")
        page.click("#history")
        assert page.is_visible("#sessionBar")
        page.wait_for_selector(".entry")
        assert page.locator(".entry").count() == 3
        page.get_by_text("删除", exact=True).first.click()
        page.get_by_text("确认删除", exact=True).click()
        assert page.locator(".entry").count() == 2
        page.click("#home")
        page.emulate_media(color_scheme="dark")
        page.wait_for_timeout(400)
        page.screenshot(path=OUTPUT / "dark.png", full_page=True)
        page.evaluate("() => { space.session.send=async()=>{throw Error('blocked')} }")
        page.click("#start")
        assert "blocked" in page.locator("#feedback").inner_text()
        assert page.evaluate("space.storage.keys().then(k=>k.length)") == 2
        page.evaluate("() => { space.session.info=async()=>{throw Error('missing')} }")
        page.click("#refresh")
        page.wait_for_selector('[data-state="unknown"]')
        assert "暂不可用" in page.locator("#sessionTitle").inner_text()
        assert "会议记录工具选型" not in page.locator("#sessionBar").inner_text()
        assert not errors, errors
        browser.close()
        print("PASS: 5 widths, selection, budget, callbacks, isolation, links, reuse, history, failure")


if __name__ == "__main__":
    run()
