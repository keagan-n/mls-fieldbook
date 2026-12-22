import json

from playwright.sync_api import expect

from .session import ROOT, Session


def updates(browser, url):
    """Exercise the UI with an in-memory bridge. Native tests cover real IPC."""
    ui = Session(browser, url)
    p = ui.page
    notes = json.loads(
        (ROOT / "desktop/release-notes.json").read_text(encoding="utf-8")
    )
    p.add_init_script(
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
    click("Exams")
    click("Choose practice exam")
    click("Start 150-minute exam")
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
    expect(p.get_by_text("Case 2 of 100")).to_be_visible()
    ui.close()
    print(
        "Desktop update prompt, cancellation, retry, backup folder and timed protection passed.",
        flush=True,
    )
