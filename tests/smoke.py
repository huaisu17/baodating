"""Run in headless Edge with an in-memory Mira bridge. No network or model requests."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "pro.mira" / "ui"
VERSION = json.loads((ROOT / "plugin.json").read_text(encoding="utf8"))["version"]
OUTPUT = ROOT.parent / ("baodating-" + VERSION + "-checks")
OUTPUT.mkdir(exist_ok=True)
BRIDGE = """
const data=window.mockData=new Map();
window.calls=[];
window.connected=true;
window.target={title:'AI 调研工具的使用反馈',agent:'Codex',sessionKey:'session-test-01234567'};
window.statusLog=[];
window.space={
  me:async()=>({id:'viewer-test',app:{id:'plugin:huaisu17.baodating@mira'}}),
  sessions:{watch:cb=>{window.signalActivity=cb;return ()=>{window.signalActivity=null}},
    list:async()=>({sessions:[{key:'example-src',title:'引用资料',agent:'Codex'},{key:'test-run',title:'后台',agent:'Codex',activity:window.activity}]})},
  service:{call:async(service,tool,args)=>{
    if(tool==='probe') return {ready:true,version:window.hostVersion||'__VERSION__'};
    if(tool==='queue') return {ids:window.queueIds||[window.serviceJob?.id].filter(Boolean)};
    if(tool==='health') return {node:'22.1.0',python:'3.11.1',scripts:true,models:2,agents:1};
    if(tool==='catalog') return args.agent?{total:2,models:[{id:'a',label:'测试模型 A',efforts:['low','high']},{id:'b',label:'测试模型 B',efforts:[]}],defaultModel:'a'}:{agents:[{id:'codex',label:'Codex'}]};
    if(tool==='focus') return {key:window.currentKey||'example-src'};
    if(tool==='cancel') {window.cancelled=args.id;return {requested:true}}
    if(tool==='archive') {window.archived=args.id;const r=data.get('run.'+args.id);if(r) data.set('run.'+args.id,{...r,archived:true});return {archived:true,sessionKey:r?.sessionKey||'test-run'}}
    window.serviceJob=data.get('job.'+args.id);
    data.set('run.'+args.id,{phase:'running',sessionKey:'test-run'});
    return {phase:'running'};
  }},
  fn:async(name,args)=>{if(name==='importReply') return importReply(args,{space}); throw Error(name)},
  storage:{
    get:async k=>({value:data.get(k)}),set:async(k,v)=>data.set(k,v),
    remove:async k=>data.delete(k),keys:async()=>[...data.keys()]},
  session:{bound:()=>connected,info:async()=>target,send:async(kind,json)=>calls.push([kind,JSON.parse(json)])},
  ui:{openExternal:async url=>window.opened=url,status:async(label,tip)=>statusLog.push([label,tip])}
};
""".replace("__VERSION__", VERSION) + (UI.parent / "functions.js").read_text(encoding="utf8").replace("export ", "") + """
window.rankEvidence=rankEvidence;
window.deliver=deliver;
window.respond=async (index,args)=>{
  const id=calls[index][1].id;
  if (args.findings) {
    await rankEvidence({id,rows:args.findings[0].sources,calls:[]},{space});
    args.findings[0].refs=['E1'];
  }
  return deliver({id,...args},{space});
};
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
        viewport = page.viewport_size
        for theme in ("dark", "light"):
            page.emulate_media(color_scheme=theme)
            page.set_viewport_size({"width": 360, "height": 640})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert page.evaluate("document.querySelector('#start').getBoundingClientRect().bottom <= innerHeight")
            assert page.evaluate("Array.from(document.images).every(img => img.naturalWidth > 0)")
            assert "自动归档" not in page.inner_text("#binding")
        page.set_viewport_size(viewport)
        page.evaluate("connected=false")
        assert page.is_enabled("#start")
        assert page.is_hidden("#suggest")
        page.fill("#topic","近 30 天，AI 会议记录工具的用户最常抱怨什么？")
        page.locator("#topic").blur()
        page.screenshot(path=OUTPUT / "independent.png", full_page=True)
        page.click("#modelBox summary")
        page.select_option("#agentChoice","codex")
        page.select_option("#modelChoice","b")
        assert page.is_disabled("#effortChoice")
        page.select_option("#modelChoice","a")
        page.select_option("#effortChoice","high")
        page.screenshot(path=OUTPUT / "models.png",full_page=True)
        page.click("#modelBox summary")
        page.click("#start")
        page.wait_for_selector(".stop")
        assert page.evaluate("serviceJob.route === 'independent' && !serviceJob.sourceKey && !calls.length")
        assert page.evaluate("serviceJob.selection.model==='a' && serviceJob.selection.effort==='high'")
        page.evaluate("window.activity='search'; signalActivity()")
        page.wait_for_selector('.runState:has-text("正在检索资料")')
        page.screenshot(path=OUTPUT / "progress.png",full_page=True)
        page.click(".stop")
        assert page.evaluate("cancelled===serviceJob.id")
        assert page.evaluate("space.storage.get('cancel.'+serviceJob.id).then(r=>r.value)")
        page.click('[data-route="linked"]')
        assert page.evaluate("signalActivity===null")
        page.wait_for_function("document.getElementById('sourceKey').value==='example-src'")
        assert "高" in page.locator("#modelSummary").inner_text()
        page.select_option("#sourceKey","example-src")
        page.wait_for_timeout(250)
        page.screenshot(path=OUTPUT / "linked.png", full_page=True)
        page.select_option("#sourceKey","test-run")
        page.evaluate("window.dispatchEvent(new Event('focus'))")
        assert page.input_value("#sourceKey") == "test-run"
        page.click("#useFocus")
        assert page.input_value("#sourceKey") == "example-src"
        page.click("#suggest")
        page.wait_for_selector(".stop")
        assert page.evaluate("serviceJob.sourceKey==='example-src' && serviceJob.depth===1 && !calls.length")
        page.click("#home")
        page.click("#modelBox summary")
        page.click("#resetModels")
        assert page.locator("#modelSummary").inner_text() == "跟随 Mira 默认"
        assert page.is_hidden("#modelChoices")
        page.evaluate("async()=>{for(const k of await space.storage.keys()) await space.storage.remove(k); connected=true}")
        page.click('[data-route="current"]')
        page.fill("#topic","")
        page.wait_for_selector('[data-state="ready"]')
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
        assert page.input_value("#topic") == ""
        assert page.evaluate("mockData.get('drafts.v6').items.some(([k,v])=>k==='current:session-test-01234567'&&v.topic==='测试问题')")
        page.fill("#topic","")
        page.click("#start")
        assert not page.evaluate("calls.length")
        page.click("#suggest")
        page.evaluate("respond(0,{topics:['怎样挑选一款会议记录工具？','其他选题']})")
        page.locator("#topics button").first.click()
        page.select_option('#method','deep')
        assert page.locator("#engineRow").is_visible()
        page.click("#engineRow summary")
        page.select_option('#method','recent')
        assert not page.is_checked("#engine")
        page.check("#engine")
        page.select_option("#sourcePreset","custom")
        page.check('#customSources input[value=hackernews]')
        page.check('#customSources input[value=devto]')
        page.click('[data-live="domestic"]')
        assert page.is_visible("#threeSites") and not page.is_visible("#budgetRow")
        page.screenshot(path=OUTPUT / "domestic.png", full_page=True)
        page.click('[data-live="true"]')
        page.screenshot(path=OUTPUT / "live.png", full_page=True)
        page.click("#start")
        page.wait_for_selector("#other h1")
        job = page.evaluate("calls[1][1]")
        assert page.evaluate("calls[1][0]") == "investigate30"
        assert (job["budget"], job["mode"], job["days"]) == (0.3, "recent", 30)
        assert job["publicEngine"] is True
        assert job["topic"].startswith("怎样")
        page.click("#home")
        page.click('[data-live="false"]')
        page.click("#start")
        page.wait_for_selector("#other h1")
        assert page.evaluate("calls[2][1].budget") == 0
        assert page.evaluate("calls[2][0]") == "investigate0"
        report = {"methods": ["recent"],"audit": [{"source": src, "status":"ok","query":"meeting", "received":4, "in_window":3, "kept":2} for src in ("hackernews","devto")], "title": "会议记录工具 · 测试样本", "summary": "先用一段多人对话测试说话人区分，再比较导出格式。",
                  "usage": "模拟数据，未联网", "limits": "仅用于界面测试。",
                  "findings": [{"claim": "第一步先验证转写准确度。", "sources": [
                      {"title": "示例原文", "url": "https://example.com/", "note": "多人会议样本", "date": page.evaluate("new Date(Date.now()+28800000).toISOString().slice(0,10)")}]}]}
        page.evaluate("r=>respond(1,r)", report)
        page.wait_for_timeout(1950)
        assert page.locator("#other h1").inner_text() == "正在调查"
        page.evaluate("r=>respond(2,r)", report)
        page.wait_for_selector(".link")
        page.click(".trace > summary")
        assert "Hacker News" in page.locator(".trace").inner_text()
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
        assert page.evaluate("space.storage.keys().then(k=>k.filter(s=>s.startsWith('job.')).length)") == 2
        page.evaluate("() => { space.session.info=async()=>{throw Error('missing')} }")
        page.click("#refresh")
        page.wait_for_selector('[data-state="unknown"]')
        assert "暂不可用" in page.locator("#sessionTitle").inner_text()
        assert "会议记录工具选型" not in page.locator("#sessionBar").inner_text()
        page.evaluate("() => {space.session.info=async()=>target; space.session.send=async(kind,json)=>calls.push([kind,JSON.parse(json)])}")
        page.click("#refresh")
        page.wait_for_selector('[data-state="ready"]')
        page.click('[data-live="domestic"]')
        page.click("#start")
        page.wait_for_selector("#other h1")
        assert page.evaluate("calls.at(-1)[0]") == "domestic34"
        assert page.evaluate("calls.at(-1)[1].budget") == 0.034
        assert page.evaluate("calls.at(-1)[1].appId") == "plugin:huaisu17.baodating@mira"
        count = page.evaluate("calls.length")
        page.get_by_text("会话已回答？粘贴导入").click()
        page.get_by_label("会话回答").fill(
            "# 会话结论\n[原文](https://example.org/test)\n"
            "[危险](javascript:alert(1)) <img src=x> https://user@example.org/"
        )
        page.get_by_text("保存到这条记录").click()
        page.wait_for_selector(".link")
        assert page.locator("#other img").count() == 0
        assert page.locator(".link").count() == 1
        page.click(".link")
        assert page.evaluate("window.opened") == "https://example.org/test"
        assert page.evaluate("calls.length") == count
        page.click("#history")
        page.locator(".entry").filter(has_text="原文导入").click()
        assert "会话结论" in page.locator("#other").inner_text()
        # Status bar convergence: rapid offline->online switch within 2.2s must flush final state,
        # tooltip must stay <=80 chars, and manual refresh must re-push status even when unchanged.
        page.click("#home")
        page.wait_for_timeout(2350)
        assert page.evaluate("statusLog.length > 0 && statusLog.at(-1)[0] === '已连接'")
        assert page.evaluate("statusLog.every(([,tip]) => tip.length <= 80)")
        page.evaluate("target={title:'长'.repeat(90),agent:'Codex',sessionKey:'sess-99'}; connected=false")
        page.click("#refresh")
        page.wait_for_selector('[data-state="offline"]')
        page.wait_for_function("() => statusLog.at(-1)?.[0] === '未连接'", timeout=3000)
        page.evaluate("connected=true")
        page.click("#refresh")
        page.wait_for_selector('[data-state="ready"]')
        assert page.evaluate("statusLog.at(-1)[0]") == "未连接"  # throttled inside 2.2s window
        page.wait_for_function("() => statusLog.at(-1)?.[0] === '已连接'", timeout=3200)
        assert page.evaluate("statusLog.at(-1)[1].length") == 80
        page.wait_for_timeout(2350)
        before = page.evaluate("statusLog.length")
        page.click("#refresh")
        page.wait_for_function(f"() => statusLog.length === {before + 1}", timeout=2000)
        assert not errors, errors
        browser.close()
        print("PASS: 5 widths, selection, budget, callbacks, isolation, links, reuse, history, failure, status sync")


if __name__ == "__main__":
    run()
