import base64
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tests'))
from smoke import BRIDGE, UI
from evidence import SAMPLE
from playwright.sync_api import sync_playwright

def uri(b):
    return "data:image/png;base64,"+base64.b64encode(b).decode()

with sync_playwright() as p:
    browser=p.chromium.launch(channel="msedge",headless=True)
    panel=browser.new_page(viewport=dict(width=370,height=800),device_scale_factor=2)
    panel.add_init_script(BRIDGE)
    panel.goto((UI/"panel.html").as_uri(),wait_until="networkidle")
    gallery=browser.new_page(viewport=dict(width=1440,height=810))
    def shot(n,name,headline,subtitle,tips,src,width=340):
        gallery.set_content(f"""<!doctype html><meta charset="utf-8"><style>
        *{{box-sizing:border-box}}body{{margin:0;width:1440px;height:810px;overflow:hidden;
        font-family:'Microsoft YaHei',sans-serif;background:#faf9f1;color:#143f37}}
        aside{{position:absolute;right:0;top:0;width:610px;height:810px;display:grid;place-items:center;
        background:radial-gradient(circle at 78% 15%,#ffbf62 0 87px,transparent 88px),linear-gradient(158deg,#e1efdf 0 58%,#b0d1bb 58% 74%,#5b9980 74%) }}
        .panel{{display:block;width:{width}px;max-height:744px;object-fit:contain;border-radius:18px;box-shadow:0 18px 52px #12352838,0 0 0 1px #14473124}}
        main{{position:absolute;left:90px;top:86px;width:675px}}header{{display:flex;align-items:center;gap:16px;font-size:28px;font-weight:bold}}
        header img{{width:54px;border-radius:15px}}header small{{font-size:20px;color:#608075;font-weight:400}}
        h1{{font-size:60px;margin:84px 0 15px;line-height:1.24;letter-spacing:-1px}}
        p{{font-size:27px;margin:0 0 50px;line-height:1.6;color:#44645b}}
        section{{font-size:24px;display:flex;align-items:center;gap:18px;margin:23px 0}}
        b{{color:#17644c;background:#dfeddf;font-size:18px;border-radius:50%;width:38px;text-align:center;line-height:38px}}
        footer{{position:absolute;left:90px;bottom:66px;color:#547369;font-size:18px;letter-spacing:2px}}
        </style><aside><img class=panel src="{uri(src)}"></aside>
        <main><header><img src="{uri((UI/'icon.png').read_bytes())}">包打听 <small> / Mira 调查助手</small></header>
        <h1>{headline}</h1><p>{subtitle}</p>
        {''.join(f'<section><b>{i}</b>{tip}</section>' for i,tip in enumerate(tips,1))}</main>
        <footer>0{n} / 03　 ·　 界面演示　 /　 离线样本</footer>""")
        if n==0:
            gallery.add_style_tag(content="header img{width:78px;border-radius:22px}header{font-size:49px}header small{font-size:22px}h1{margin-top:67px;font-size:55px}footer{letter-spacing:1px}")
            gallery.locator('footer').evaluate("f=>f.textContent='Mira 右侧栏　 /　 六种调查方法　 /　 界面演示'")
        gallery.screenshot(path=UI.parent/'assets'/(f'shot-{n}-{name}.png' if n else 'cover.png'))
    shot(0,"cover","从一个问题，到一份报告","查动态、看口碑、比竞品，沿着原文核实结论。",[
      "独立后台调查，也可引用会话中的回答","默认仅查网页，无需个人 Plus","核对支持材料和反例，复制交接摘要"],panel.screenshot())
    panel.click("#example")
    panel.locator("#topic").blur()
    panel.wait_for_timeout(500)
    shot(1,"guide","在侧栏，直接开始调查","独立调查无需打开工作会话。",[
      "输入问题，或试填示例看看效果","默认仅查网页，无需个人 Plus","后台调查消耗模型用量，结束后自动归档"],panel.screenshot())
    panel.set_viewport_size(dict(width=415,height=1800))
    panel.click("#strategyBox summary")
    panel.select_option("#templateChoice","p0")
    panel.locator("#templateChoice").blur()
    shot(2,"modes-budget","把常用查法存成模板","六种调查方法可单独使用，也能搭配。",[
      "选一个内置模板，再按需调整","指定优先来源、调查重点和报告结构","模板不保存问题、会话或付费设置"],panel.locator("#strategyBox").screenshot(),500)
    panel.set_viewport_size(dict(width=560,height=738))
    panel.reload(wait_until="networkidle")
    panel.evaluate(SAMPLE)
    panel.click("#history")
    panel.locator(".entry").first.click()
    panel.wait_for_selector(".reportActions")
    panel.evaluate("window.scrollTo(0,0)")
    example=panel.screenshot()
    gallery.set_content(f"""<!doctype html><meta charset="utf-8"><style>
    *{{box-sizing:border-box}}
    body{{margin:0;display:grid;grid-template-columns:1fr 660px;height:810px;color:#143f37;
    background:#faf9f1;font-family:'Microsoft YaHei',sans-serif}}
    main{{padding:67px 0 0 86px}}header{{display:flex;gap:14px;align-items:center;font-size:26px;font-weight:bold}}
    header img{{width:54px;border-radius:15px}}h1{{font-size:50px;line-height:1.3;margin:54px 0 28px}}
    article{{border:1px solid #cddbcf;border-radius:20px;padding:23px 27px;width:610px;background:white;font-size:23px;line-height:1.6}}
    article b{{color:#697872;font-size:19px}}p{{margin:8px 0}}h2{{font-size:25px;color:#12644e;margin:35px 0 13px}}
    .feature{{font-size:22px;margin:11px 0}}.feature b{{color:#12644e;margin-right:12px}}
    footer{{position:absolute;bottom:44px;left:86px;color:#547369;font-size:17px;letter-spacing:1px}}
    aside{{display:grid;place-items:center;background:linear-gradient(158deg,#e1efdf 0 58%,#b0d1bb 58% 74%,#5b9980 74%)}}
    aside img{{width:515px;border-radius:17px;box-shadow:0 18px 52px #12352838}}
    </style><main><header><img src="{uri((UI/'icon.png').read_bytes())}">包打听　/　证据报告</header>
    <h1>这个 AI 工具，<br>真的值得付费吗？</h1>
    <article><b>普通对话 · 简答示例</b><p>整体口碑还不错，功能也比较实用，具体看你的使用频率和预算。</p></article>
    <h2>包打听报告里，还能看到</h2>
    <div class=feature><b>01</b>哪些材料支持结论，哪些提出质疑</div>
    <div class=feature><b>02</b>每个编号对应的原文、日期与来源类型</div>
    <div class=feature><b>03</b>引用检查结果和需要留意的局限</div>
    <footer>03 / 03　 ·　 同题示例　 /　 两侧均为离线演示</footer>
    </main><aside><img src="{uri(example)}"></aside>""")
    gallery.screenshot(path=UI.parent/"assets"/"shot-3-report-history.png")
    browser.close()
