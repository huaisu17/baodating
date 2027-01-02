"""Offline install scenarios against the public package and a simulated Mira session."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from smoke import BRIDGE, UI, OUTPUT

ui = Path(sys.argv[1]).resolve() / "pro.mira/ui" if len(sys.argv) > 1 else UI

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    for scenario in ("none", "denied", "offline", "late"):
        page = browser.new_page(viewport={"width": 370, "height": 800})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(6000)
        page.add_init_script(BRIDGE + {
            "none": "delete space.service;",
            "denied": "space.service.call=async()=>{throw Error('permission denied')};",
            "offline": "delete space.service; connected=false;",
            "late": "space.service.call=async()=>new Promise((_,fail)=>window.rejectProbe=fail);",
        }[scenario])
        page.goto((ui / "panel.html").as_uri(), wait_until="networkidle")
        if scenario == "late":
            page.fill("#topic", "保留独立草稿")
            page.evaluate("rejectProbe(Error('offline'))")
            page.wait_for_selector("#sessionHint:has-text('后台需要')")
            assert page.input_value("#topic") == "保留独立草稿"
            assert page.is_hidden("#fallbackHint") and page.is_disabled("#start")
        else:
            page.wait_for_selector("#fallbackHint")
            assert page.get_attribute('[data-route="current"]', "aria-pressed") == "true"
            if scenario == "offline":
                assert page.is_disabled("#start")
                page.evaluate("connected=true")
                page.click("#refresh")
            page.wait_for_selector('[data-state="ready"]')
            assert page.is_enabled("#start") and not page.is_checked("#engine")
            assert page.evaluate("calls.length === 0 && !window.serviceJob")
            page.fill("#topic", "近一个月有哪些新变化？")
            page.select_option("#method", "recent")
            if scenario == "none":
                page.locator("#topic").blur()
                page.screenshot(path=OUTPUT / "current-web.png", full_page=True)
            page.click("#start")
            page.wait_for_function("calls.length === 1")
            name, params = page.evaluate("calls[0]")
            assert name == "investigate0" and params["budget"] == 0
            assert not params["publicEngine"] and not params["domestic"]
            assert params["appId"] == "plugin:huaisu17.baodating@mira"
            page.evaluate("() => rankEvidence({id:calls[0][1].id,rows:[],calls:[]},{space})")
            page.evaluate("""() => deliver({id:calls[0][1].id,methods:['recent'],
              fallback:'未开启公开源脚本',title:'仅网页测试完成',summary:'离线演示',
              findings:[],limits:'演示',usage:'网页'},{space})""")
            page.wait_for_selector("#other h1:has-text('仅网页测试完成')")
        assert not errors, errors
        page.close()
    browser.close()
    print("PASS: no service, denied permissions, disconnected session, slow startup, web-only return")
