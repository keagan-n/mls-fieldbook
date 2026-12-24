"""Interaction regressions in isolated test profiles with delayed desktop replies."""

from playwright.sync_api import expect

from .session import KEY, Session


def reset_progress(browser, url):
    ui = Session(browser, url)
    p = ui.page
    click = ui.click
    downloads = []
    p.on("download", lambda file: downloads.append(file))
    click("Start practice")
    p.locator(".choice").first.click()
    click("Check answer")
    click("Save lesson")
    click("Save & exit")
    saved = ui.profile()
    assert len(saved["log"]) == 1 and saved["readingList"]
    p.evaluate("localStorage.setItem('unrelated','keep')")
    click("Progress")
    click("Manage data")
    ui.screen("data-controls")
    click("Start fresh")
    p.keyboard.press("Escape")
    assert ui.profile() == saved
    click("Start fresh")
    ui.sizes("reset-confirm")
    # A refused write should never look like a successful save.
    p.evaluate(
        "() => {window.saveItem=Storage.prototype.setItem;Storage.prototype.setItem=()=>{}}"
    )
    click("Reset progress")
    dialog = p.get_by_role("dialog")
    expect(dialog.get_by_role("alert")).to_contain_text("Couldn’t confirm")
    assert ui.profile() == saved
    ui.screen("reset-failed")
    p.evaluate("() => {Storage.prototype.setItem=window.saveItem}")
    click("Retry reset")
    expect(dialog).to_have_count(0)
    expect(p.get_by_text("Progress reset", exact=True)).to_be_visible()
    expect(ui.button("Resume practice")).to_have_count(0)
    assert ui.profile() == dict(
        version=1, log=[], saved=[], recent=[], notes={}, read=[]
    )
    assert not downloads
    assert p.evaluate("localStorage.getItem('unrelated')") == "keep"
    ui.screen("reset-success")
    ui.sizes("reset-success")
    p.reload(wait_until="networkidle")
    expect(ui.button("Start practice")).to_be_visible()
    assert ui.profile()["log"] == [] and "session" not in ui.profile()

    # Another writer must not be silently overwritten or leave reset unusable.
    click("Progress")
    click("Start fresh")
    p.evaluate("([k,v])=>localStorage.setItem(k,JSON.stringify(v))", [KEY, saved])
    click("Reset progress")
    expect(dialog.get_by_role("alert")).to_contain_text("Saved progress changed")
    assert ui.profile() == saved
    click("Reopen saved progress")
    expect(ui.button("Resume practice")).to_be_visible()
    assert ui.profile() == saved
    click("Progress")
    click("Start fresh")
    ui.button("Reset progress").press("Enter")
    expect(p.get_by_text("Progress reset", exact=True)).to_be_visible()
    assert not ui.profile()["log"]
    ui.close()
    print(
        "Reset click, keyboard, retry, conflict, confirmation and restart passed.",
        flush=True,
    )


def waiting(browser, url):
    ui = Session(browser, url)
    p = ui.page
    p.add_init_script("""(() => {
      const wait = name => new Promise(resolve=>window[name]=resolve)
      window.fieldbookLibrary={bank:()=>wait('finishBank'),image:async()=>null}
      window.fieldbookTransfer={
        status:async()=>({count:0}),
        inspect:()=>wait('finishInspect'),
        cancel:async()=>({})
      }
      window.fieldbookDesktop={
        onCommand(){return ()=>{}},
        updates:{
          status:()=>wait('finishStatus'),
          subscribe(cb){window.pushStateFromApp=cb;return ()=>{}},
          check:()=>wait('finishCheck'),
          backups:()=>wait('finishFolder')
        }
      }
    })()""")
    p.reload(wait_until="networkidle")
    expect(p.get_by_text("Opening your study library…")).to_be_visible()
    expect(ui.button("Start practice")).to_have_count(0)
    ui.screen("opening-library")
    p.evaluate("finishBank(null)")
    ui.click("Progress")
    ui.click("Manage data")
    ui.click("Open update backups")
    expect(ui.button("Opening folder…")).to_be_disabled()
    expect(ui.button("Start fresh")).to_be_disabled()
    p.evaluate("finishFolder(false)")
    expect(p.get_by_role("alert")).to_contain_text("first automatic backup")
    p.evaluate("() => {File.prototype.text=()=>new Promise(r=>window.finishRead=r)}")
    p.locator("input[type=file]").set_input_files(
        {"name": "demo.json", "mimeType": "application/json", "buffer": b"{}"}
    )
    expect(ui.button("Reading backup…")).to_be_disabled()
    p.evaluate("finishRead('invalid')")
    expect(p.get_by_role("alert")).to_contain_text("could not be verified")
    ui.click("Import library")
    p.get_by_label("Library password").fill("test passphrase only")
    ui.click("Choose library file")
    expect(ui.button("Checking library file…")).to_be_disabled()
    expect(ui.button("Cancel")).to_be_disabled()
    p.keyboard.press("Escape")
    expect(p.get_by_role("dialog")).to_be_visible()
    ui.screen("checking-library")
    p.evaluate("finishInspect({cancelled:true})")
    ui.click("Cancel")
    ui.click("Check for updates", False)
    expect(p.get_by_text("Looking for a new release on GitHub…")).to_be_visible()
    p.evaluate("""()=>{
        pushStateFromApp({phase:"current",current:"1.0.0"})
        finishStatus({phase:"idle",current:"0.1.0"})
        finishCheck({phase:"checking",current:"0.1.0"})
    }""")
    expect(p.get_by_role("dialog")).to_contain_text("You’re up to date")
    ui.click("Done")
    ui.click("Library")
    search = p.get_by_role("searchbox")
    search.fill("this term has no match")
    ui.click("Clear search")
    expect(search).to_be_focused()
    expect(search).to_have_value("")
    ui.close()
    print(
        "Slow startup, restore, import, native dialogs, update ordering and search passed.",
        flush=True,
    )
