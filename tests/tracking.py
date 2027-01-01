"""Exercise the tracking panel with simulated dates and local reports only."""
from playwright.sync_api import sync_playwright
from smoke import BRIDGE, OUTPUT, UI

MOCK = """
const original=space.service.call;
window.followCalls=[];
window.now=Date.now();
Date.now=()=>window.now;
Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copied=t}}});
const finding=(claim,path)=>({claim,sources:[{title:'示例来源 '+path,url:'https://example.org/'+path,date:'',note:'离线演示'}]});
const old='bdt-0123456789abcdef';
const seed={id:old,topic:'  AI 会议记录工具的团队版有什么变化？  ',mode:'compare',days:30,
  kind:'investigate',at:now-7*86400000,sourceKey:'private',depth:5,budget:0.3,
  result:{title:'团队版功能变化',summary:'旧版报告 · 离线样本',limits:'模拟样本',usage:'模拟',
    findings:[finding('支持两种导出格式','docs'),finding('可以导出会议纪要','intro')]}};
mockData.set('job.'+old,seed);
// Another user's due watch with the same topic must stay hidden and must not block this user.
mockData.set('watch.bdt-otheruserwatch0001',{id:'bdt-otheruserwatch0001',owner:'other-user',
  topic:'AI 会议记录工具的团队版有什么变化？',mode:'compare',days:30,interval:1,auto:false,
  revision:'ro1',changed:now-10*86400000,counter:false,base:''});
space.service.call=async(s,tool,args)=>{
  if(tool!=='follow') return original(s,tool,args);
  followCalls.push(args);
  const plan=mockData.get('watch.'+args.id);
  const last=mockData.get('pulse.'+args.id);
  const id='bdt-abcdef012345678'+followCalls.length;
  const job={...seed,id,topic:plan.topic,route:'independent',owner:args.owner,at:now,budget:0,watchId:plan.id,
    baseline:last?.last||plan.base,result:{...seed.result,summary:'本轮报告 · 离线样本',
    findings:[finding('支持三种导出格式','docs'),finding('可以导出会议纪要','intro'),
      finding('新增发言人标签导出','updates')]}};
  mockData.set('job.'+id,job);
  mockData.set('run.'+id,{phase:'done',actualModel:'离线测试模型'});
  mockData.set('pulse.'+args.id,{last:id,revision:args.revision,at:now,used:args.automatic?1:0});
  return {id};
};
"""


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 370, "height": 920})
        page.set_default_timeout(7500)
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.add_init_script(BRIDGE + MOCK)
        page.goto((UI / "panel.html").as_uri())
        page.click("#history")
        page.locator(".entry").first.click()
        page.get_by_text("追踪此主题", exact=True).click()
        page.wait_for_selector(".watchCard")
        assert page.locator(".watchCard").count() == 1
        assert page.is_hidden("#dueDot")
        assert page.evaluate("followCalls.length") == 0
        assert page.evaluate("""() => {const item=[...mockData.entries()].find(([k,v])=>k.startsWith('watch.')&&v.owner==='viewer-test')[1];
            return !item.auto && item.interval===7 && !item.sourceKey && !item.budget}""")
        page.get_by_text("立即复查", exact=True).click()
        page.wait_for_selector(".changes h3")
        delta = page.inner_text(".changes")
        assert "新增结论 1" in delta and "表述变化 1" in delta and "新引用 1" in delta
        assert "可以导出会议纪要" not in delta
        assert page.is_hidden(".fullReport .lead")
        page.screenshot(path=OUTPUT / "delta.png", full_page=True)
        page.get_by_text("复制 Markdown", exact=True).click()
        assert page.evaluate("copied.includes('表述变化')&&copied.includes('可以导出会议纪要')")
        page.click("#following")
        page.select_option(".watchCard select", "1")
        page.get_by_text("开启自动", exact=True).click()
        assert page.evaluate("followCalls.length") == 1
        page.get_by_text("确认自动复查 3 次", exact=True).click()
        page.wait_for_selector(".watchCard:has-text('自动剩 3 次')")
        page.evaluate("window.now+=5*86400000")
        page.evaluate("() => follows.tick()")
        page.evaluate("() => follows.tick()")
        assert page.evaluate("followCalls.length===2 && followCalls[1].automatic")
        assert "自动剩 2 次" in page.inner_text(".watchCard")
        page.click("#home")
        page.fill("#topic", "技术社区最近在讨论哪些新功能？")
        page.click("#watchTopic")
        page.wait_for_function("document.querySelectorAll('.watchCard').length===2")
        page.screenshot(path=OUTPUT / "tracking.png", full_page=True)
        for width in [254, 280, 320, 380, 540]:
            page.set_viewport_size({"width": width, "height": 850})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.get_by_text("暂停自动", exact=True).click()
        page.wait_for_function("document.querySelectorAll('.watchCard').length===2")
        page.evaluate("window.now+=8*86400000")
        page.evaluate("() => follows.tick()")
        assert page.is_visible("#dueDot")
        assert page.evaluate("followCalls.length===2 && calls.length===0")
        page.get_by_text("取消追踪", exact=True).first.click()
        page.get_by_text("确认取消追踪", exact=True).click()
        page.wait_for_function("document.querySelectorAll('.watchCard').length===1")
        assert page.evaluate("[...mockData.keys()].filter(k=>k.startsWith('job.')).length===3")
        assert not errors, errors
        browser.close()
        print("PASS: track, compare, export, consent, reminders, pause, remove and widths")


if __name__ == "__main__":
    run()
