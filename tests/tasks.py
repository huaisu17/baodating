"""Task center with synthetic Mira receipts. Never starts a real model."""
from playwright.sync_api import sync_playwright
from smoke import BRIDGE, OUTPUT, UI


TASKS = """
window.queueIds=[];
window.requests=[];
const originalCall=space.service.call;
space.service.call=async (service,tool,args)=>{
  requests.push(tool);
  const id=args.id;
  if(tool==='run'||tool==='requeue'){
    queueIds.push(id);
    mockData.set('run.'+id,{phase:queueIds.length===1?'running':'queued',queuedAt:Date.now()});
    return {phase:'queued',position:queueIds.length};
  }
  if(tool==='cancel'){
    queueIds.splice(queueIds.indexOf(id),1);
    mockData.set('run.'+id,{phase:'cancelled'});
    return {requested:true};
  }
  return originalCall(service,tool,args);
};
window.finishFirst=()=>{
  const id=queueIds.shift();
  const job=mockData.get('job.'+id);
  mockData.set('job.'+id,{...job,result:{title:'会议记录工具调研',findings:[],limits:'离线示例',summary:'样例',usage:'仅网页'}});
  mockData.set('run.'+id,{phase:'done',actualModel:'测试模型'});
  if(queueIds.length) mockData.set('run.'+queueIds[0],{phase:'running'});
};
"""


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 356, "height": 800})
        page.set_default_timeout(8500)
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.add_init_script(BRIDGE + TASKS)
        page.goto((UI / "panel.html").as_uri())
        for title in ["会议记录工具调研", "语音转写的准确率", "对比不同方案的成本", "收集使用中的反例"]:
            page.fill("#topic", title)
            page.click("#start")
            page.wait_for_selector(".stop")
            page.get_by_text("继续添加调查", exact=True).click()
        page.fill("#topic", "还在输入的草稿")
        page.click("#history")
        page.wait_for_selector(".entry:has-text('前方 3 项')")
        assert page.locator(".entry").count() == 4
        page.screenshot(path=OUTPUT / "queue.png", full_page=True)
        page.locator(".entry").last.click()
        page.get_by_text("取消排队", exact=True).click()
        page.wait_for_selector("#other h1:has-text('已停止')")
        page.click("#home")
        page.evaluate("finishFirst()")
        page.wait_for_selector("#taskNews:visible")
        assert page.locator("#taskNews img").evaluate("img => img.naturalWidth > 0")
        assert page.input_value("#topic") == "还在输入的草稿"
        page.evaluate("""() => {
            const id=queueIds.shift();
            mockData.set('run.'+id,{phase:'failed',message:'模拟连接断开'});
            queueIds.length=0;
        }""")
        page.click("#history")
        page.wait_for_selector(".entry:has-text('排队已暂停')")
        assert page.locator(".entry").count() == 4
        page.screenshot(path=OUTPUT / "tasks.png", full_page=True)
        for width in [254, 320, 370, 540]:
            page.set_viewport_size({"width": width, "height": 790})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.set_viewport_size({"width": 356, "height": 800})
        page.click('[data-group="review"]')
        assert page.locator(".entry").count() == 2
        page.locator(".entry:has-text('未完成')").click()
        page.wait_for_selector("button:has-text('编辑后重试')")
        assert "模拟连接断开" in page.inner_text(".runState")
        resume = page.locator("button:has-text('恢复原任务')")
        assert resume.is_hidden()
        page.evaluate("""() => {
            const [,run]=[...mockData].find(([key,v])=>key.startsWith('run.') && v.phase==='failed');
            run.sessionKey='test-run';
        }""")
        resume.wait_for(state="visible")
        page.click("#history")
        page.locator(".entry:has-text('排队已暂停')").click()
        page.wait_for_selector("button:has-text('继续排队')")
        page.screenshot(path=OUTPUT / "paused.png", full_page=True)
        page.get_by_text("继续排队", exact=True).click()
        assert page.evaluate("requests.filter(x=>x==='requeue').length") == 0
        page.click("button:has-text('确认继续')")
        page.wait_for_selector(".runState:has-text('后台执行中')")
        assert page.evaluate("requests.filter(x=>x==='requeue').length") == 1
        page.click("#taskLink")
        page.wait_for_selector("#other h1:has-text('会议记录工具调研')")
        page.click("#history")
        page.wait_for_selector(".entry")
        assert page.is_hidden("#taskNews")
        assert page.evaluate("requests.filter(x=>x==='run').length") == 4
        assert not page.evaluate("calls.length")
        assert not errors, errors
        browser.close()
        print("PASS: center, filters, cancellation, unread alerts, failed tasks, confirmed continuation")


if __name__ == "__main__":
    run()
