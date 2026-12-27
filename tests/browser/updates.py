import json

from playwright.sync_api import expect

from .session import KEY, ROOT, Session


def updates(browser, url):
    """Exercise the UI with an in-memory bridge. Native tests cover real IPC."""
    ui = Session(browser, url)
    p = ui.page
    notes = json.loads(
        (ROOT / "desktop/release-notes.json").read_text(encoding="utf-8")
    )
    desktop = (
        """
        const offer={phase:'available',current:'0.3.99',size:131000000,..."""
        + json.dumps(notes)
        + """}
        let state=offer
        let subscriber
        window.updateState=(next)=>{state={...next};subscriber?.(state)}
        window.fieldbookDesktop={
          onCommand(handler){ window.triggerMenu=handler; return ()=>{} },
          updates:{
            subscribe(handler){subscriber=handler;return ()=>{}},
            status:async()=>state,
            check:async()=>{window.updateState(offer);return state},
            install:async()=>{
              window.upgradeAttempts=(window.upgradeAttempts||0)+1
              window.updateState({...offer,phase:'downloading',percent:37})
              return state
            },
            cancel:async()=>{window.updateState(offer);return state},
            backups:async()=>false,
            releases:async()=>{}
          }
        }
        """
    )
    p.add_init_script(desktop)
    p.reload(wait_until="networkidle")
    click, button = ui.click, ui.button
    strip = p.locator(".update-strip")
    dialog = p.locator("dialog")
    expect(strip).to_contain_text(notes["version"])
    ui.screen("update-available")
    ui.sizes("update-available")
    click("What’s new")
    expect(dialog).to_contain_text(notes["notes"][0])
    ui.screen("update-details")
    ui.sizes("update-details")
    dialog.get_by_role("button", name="Later").click()
    expect(strip).to_have_count(0)
    p.evaluate("triggerMenu('updates')")
    expect(dialog).to_contain_text(notes["version"])
    click("Update and restart")
    expect(p.get_by_role("progressbar")).to_have_attribute("value", "37")
    p.keyboard.press("Escape")
    expect(dialog).to_be_visible()
    click("Cancel download")
    expect(dialog).to_contain_text("Update available")
    p.evaluate("updateState({current:'0.3.99',phase:'error',error:'download'})")
    expect(dialog).to_contain_text("could not be verified")
    click("Try again")
    expect(dialog).to_contain_text("Update available")
    p.evaluate("updateState({current:'0.3.99',phase:'current'})")
    expect(dialog).to_contain_text("You’re up to date")
    click("Done")
    click("Progress")
    click("Open update backups")
    expect(p.locator(".backup")).to_contain_text("first automatic backup")
    click("Library")
    click("Custom practice")
    click("Timed practice")
    p.locator("#size").fill("5")
    p.locator("#size").press("Enter")
    click("Start session")
    p.keyboard.press("a")
    click("Next case")
    deadline = ui.profile()["session"]["deadline"]
    p.evaluate("triggerMenu('updates')")
    expect(dialog).to_contain_text("timer is still running")
    expect(button("Update and restart")).to_be_disabled()
    p.keyboard.press("Escape")
    click("Save & exit")
    expect(strip).to_have_count(0)
    click("Check for updates", False)
    expect(button("Update and restart")).to_be_disabled()
    assert ui.profile()["session"]["deadline"] == deadline
    assert p.evaluate("upgradeAttempts") == 1
    p.keyboard.press("Escape")
    click("Resume practice")
    expect(p.get_by_text("Case 2 of 5")).to_be_visible()
    ui.close()
    print(
        "Desktop update prompt, cancellation, retry, backup folder and timed protection passed.",
        flush=True,
    )
    reconnect_library(browser, url, desktop)


def reconnect_library(browser, url, desktop):
    """Missing local material must leave the saved profile available for recovery."""
    ui = Session(browser, url)
    p = ui.page
    p.add_init_script(desktop)
    case = "LX" + "0123456789abcdefabcd"
    p.add_init_script("""(() => {
        const bank = (id) => JSON.stringify({
          version:1,items:[{id,lessonId:"chem-glucose",stem:"Synthetic local case",
          options:["One","Two","Three","Four"],explanation:"Synthetic explanation"}],figures:{}
        })
        const match=bank("LX0123456789abcdefabcd")
        window.fieldbookTransfer={
          status:async()=>sessionStorage.getItem("bank")?{count:1}:{locked:true},
          inspect:async()=>({raw:window.matchBank?match:bank("LX"+"1".repeat(20)),count:1,books:0,images:0}),
          cancel:async()=>({ok:true}),
          activate:async()=>{sessionStorage.setItem("bank",match);return {ok:true}}
        }
        window.fieldbookLibrary={bank:async()=>sessionStorage.getItem("bank"),image:async()=>null}
    })()""")
    profile = ui.profile()
    profile["log"] = [
        {"id": case, "pick": 0, "at": 10, "mode": "Study", "unsure": False}
    ]
    profile["notes"][case] = {"rule": "Review 5 µm", "reason": "First try"}
    # Formatting and Unicode must survive export without parsing and reserializing.
    raw = json.dumps(profile, indent=2, ensure_ascii=False) + "\n"

    def store(value):
        p.evaluate("([key, raw]) => localStorage.setItem(key, raw)", [KEY, value])

    store(raw)
    p.reload(wait_until="networkidle")
    heading = p.get_by_role("heading", name="Reconnect your study library")
    expect(heading).to_be_visible()
    p.set_viewport_size({"width": 760, "height": 630})
    ui.screen("reconnect")
    ui.click("Start fresh")
    ui.click("Cancel")
    expect(heading).to_be_visible()
    with p.expect_download() as download:
        ui.click("Export saved progress")
    assert download.value.path().read_bytes() == raw.encode("utf-8")
    assert p.evaluate("key => localStorage.getItem(key)", KEY) == raw

    # Simulate another window changing the saved bytes while recovery is open.
    store(raw + " ")
    ui.click("Update and restart")
    expect(p.locator("dialog")).to_contain_text("Your saved progress changed")
    assert p.evaluate("window.upgradeAttempts || 0") == 0
    assert p.evaluate("key => localStorage.getItem(key)", KEY) == raw + " "

    store(raw)
    p.reload(wait_until="networkidle")
    expect(heading).to_be_visible()
    ui.click("Update and restart")
    expect(p.get_by_role("progressbar")).to_have_attribute("value", "37")
    assert p.evaluate("window.upgradeAttempts") == 1
    assert p.evaluate("key => localStorage.getItem(key)", KEY) == raw

    p.reload(wait_until="networkidle")
    ui.click("Import library")
    password = p.get_by_label("Library password")
    password.fill("sample test password")
    ui.click("Choose library file")
    expect(p.get_by_role("alert")).to_contain_text("missing questions")
    assert p.evaluate("sessionStorage.getItem('bank')") is None
    assert p.evaluate("key => localStorage.getItem(key)", KEY) == raw
    p.evaluate("window.matchBank=true")
    password.fill("sample test password")
    ui.click("Choose library file")
    ui.click("Use library and reload")
    expect(heading).to_have_count(0)
    # The new bank recognizes the saved ID but has no reviewed practice questions.
    ui.click("Progress")
    expect(p.locator(".numbers h2").first).to_have_text("—")
    expect(p.get_by_text("Progress saved locally")).to_be_visible()
    assert ui.profile() == profile
    downloads = []
    p.on("download", lambda download: downloads.append(download))
    p.evaluate("localStorage.setItem('unrelated','untouched')")
    ui.click("Manage data")
    ui.click("Start fresh")
    ui.screen("reset-progress")
    ui.click("Cancel")
    assert ui.profile() == profile
    ui.click("Start fresh")
    ui.click("Reset progress")
    expect(p.get_by_text("No library practice questions available")).to_be_visible()
    expect(ui.button("Start practice")).to_have_count(0)
    assert ui.profile()["log"] == []
    assert p.evaluate("localStorage.getItem('unrelated')") == "untouched"
    assert not downloads
    ui.click("Progress")
    expect(p.locator(".numbers h2").first).to_have_text("—")
    p.evaluate("sessionStorage.removeItem('bank')")
    store(raw)
    p.reload(wait_until="networkidle")
    ui.click("Start fresh")
    ui.click("Reset progress")
    expect(p.get_by_text("No library practice questions available")).to_be_visible()
    expect(ui.button("Start practice")).to_have_count(0)
    assert ui.profile()["log"] == []
    assert not downloads
    ui.close()
    print(
        "Missing library export, safe update and progress recovery passed.", flush=True
    )
