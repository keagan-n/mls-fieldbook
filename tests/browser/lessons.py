import json
import re

from playwright.sync_api import expect

from .session import KEY, LESSONS, ROOT, Session


def curriculum(browser, url):
    """Read every lesson at the minimum desktop width, including the new cases."""
    ui = Session(browser, url)
    p = ui.page
    p.set_viewport_size({"width": 760, "height": 800})
    ui.click("Library")
    p.get_by_role("searchbox").wait_for()
    for lesson in LESSONS:
        title = lesson["title"]
        p.get_by_role("searchbox").fill(title)
        p.locator(".lesson-row").filter(
            has_text=re.compile("^" + re.escape(title))
        ).first.click()
        article = p.locator("article")
        expect(article.locator("h1")).to_have_text(title)
        expect(article.locator(".example strong")).to_have_text(
            lesson["example"]["prompt"]
        )
        expect(article.locator(".walkthrough p")).to_have_text(
            lesson["walkthrough"]["prompt"]
        )
        expect(article.locator(".walkthrough li")).to_have_text(
            lesson["walkthrough"]["steps"]
        )
        recall = article.locator("details").filter(has_text="Reveal explanation")
        assert not recall.evaluate("el => el.open"), title
        recall.locator("summary").click()
        expect(recall).to_contain_text(lesson["recall"]["solution"])
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), title
        assert article.locator(".walkthrough li").evaluate_all(
            "items => items.every(el => el.scrollWidth <= el.clientWidth + 1)"
        ), title
        ui.click("All lessons")
    assert ui.profile()["log"] == []
    ui.close()
    print(
        f"All {len(LESSONS)} lessons, worked cases and recall answers passed at 760px.",
        flush=True,
    )


def lessons(browser, url):
    ui = Session(browser, url)
    p = ui.page
    ui.click("Start with a lesson")
    expect(p.locator("article")).to_be_visible()
    ui.click("All lessons")
    ui.screen("library")
    assert p.locator(".lesson-row").count() == 9
    p.locator(".lesson-row").first.click()
    p.get_by_text("Textbook references", exact=False).click()
    expect(p.locator("article .links")).to_contain_text("PDF p.")
    assert p.locator("article a").count() == 0
    ui.screen("book-lesson", True)
    ui.click("Mark as read")
    ui.click("Practice this lesson")
    for i in range(3):
        p.keyboard.press("a")
        ui.click("Check answer")
        p.get_by_text("Sources and case ID", exact=False).click()
        expect(p.locator(".feedback .links")).to_contain_text("PDF p.")
        if i < 2:
            ui.click("Next question")
    expect(ui.button("Continue practice")).to_be_enabled()
    ui.click("Finish & review")
    ui.click("Done reviewing")
    assert len(ui.profile()["read"]) == 1
    ui.close()


def all_cases(browser, url):
    """Check presentation, scoring and page attribution for the entire study set."""
    ui = Session(browser, url)
    p = ui.page
    lookup = {
        q["id"]: q
        for q in json.loads((ROOT / "app/generated.json").read_text())["cases"]
    }
    ui.click("Library")
    ui.click("Custom practice")
    p.locator("#size").fill(str(len(lookup)))
    p.locator("#size").press("Enter")
    ui.click("Start session")
    seen = set()
    for i in range(len(lookup)):
        ui.click("Show choices", False)
        item = ui.profile()["session"]["items"][i]
        q = lookup[item["id"]]
        seen.add(item["id"])
        expect(p.locator(".stem")).to_have_text(q["stem"])
        expect(p.locator(".choice")).to_have_count(4)
        expect(p.locator(".feedback, .links")).to_have_count(0)
        for j, original in enumerate(item["order"]):
            expect(p.locator(".choice").nth(j)).to_contain_text(q["options"][original])
        selected = i % 4
        p.locator(".choice").nth(item["order"].index(selected)).click()
        ui.click("Check answer")
        expect(p.locator(".why.right")).to_contain_text(q["options"][0])
        for explanation in q["why"]:
            expect(p.locator(".feedback")).to_contain_text(explanation)
        expect(p.locator(".feedback .links span")).to_have_text(q["sources"])
        assert ui.profile()["log"][-1]["pick"] == selected
        if i + 1 < len(lookup):
            ui.click("Next case")
    assert seen == set(lookup)
    ui.close()
    print(
        f"All {len(seen)} question presentations, keys, choices, rationales and source labels passed.",
        flush=True,
    )


def retired(browser, url):
    ui = Session(browser, url)
    p = ui.page
    state = ui.profile()
    old = "HEX004"
    state.update(
        {
            "read": ["chem-acid"],
            "lastLesson": "chem-acid",
            "readingList": ["chem-acid", "book-globin"],
            "reading": {"chem-acid": 0.4},
            "saved": [old],
            "notes": {old: {"reason": "Earlier note", "rule": "My own note"}},
            "log": [{"id": old, "pick": 2, "mode": "Study", "at": 10, "unsure": False}],
            "session": {
                "mode": "Timed",
                "phase": "answer",
                "started": 10,
                "deadline": 90010,
                "title": "Previous session",
                "index": 0,
                "items": [{"id": old, "order": [1, 3, 2, 0], "pick": 1}],
            },
        }
    )
    p.evaluate("([k,v])=>localStorage.setItem(k,JSON.stringify(v))", [KEY, state])
    p.reload(wait_until="networkidle")
    expect(p.get_by_text("Session unavailable")).to_be_visible()
    assert ui.profile() == state
    expect(ui.button("Resume practice")).to_have_count(0)
    ui.click("Discard session")
    ui.click("Cancel")
    assert ui.profile() == state
    ui.click("Discard session")
    p.get_by_role("dialog").get_by_role("button", name="Discard session").click()
    state.pop("session")
    expect(ui.button("Start practice").first).to_be_visible()
    assert ui.profile() == state
    expect(p.locator(".reading-shelf")).to_contain_text("0 of 1 read")
    ui.click("Progress")
    expect(p.locator(".numbers h2").first).to_have_text("0 / 27")
    expect(p.locator(".numbers h2").last).to_have_text("0")
    expect(p.get_by_text("1 earlier lesson", exact=False)).to_be_visible()
    assert ui.profile()["read"] == ["chem-acid"]
    ui.click("Review & notes")
    p.get_by_text("Saved items and notes", exact=False).click()
    expect(p.get_by_text("My own note")).to_be_visible()
    expect(ui.button("Review 1 case")).to_have_count(0)
    ui.close()
    print("Retired session, unchanged history and notes passed.", flush=True)


def lesson_exit(browser, url):
    """Exercise grouped selection, reader detours and cancellation without losing work."""
    ui = Session(browser, url)
    page, click = ui.page, ui.click
    page.set_viewport_size({"width": 760, "height": 650})
    click("Choose topics")
    modal = page.get_by_role("dialog")
    expect(modal.locator(".subject-group")).to_have_count(3)
    click("Select Hemoglobin structure")
    expect(ui.button("Use 2 topics")).to_be_enabled()
    click("Deselect Hemoglobin structure")
    click("Select Antibodies and blood groups")
    click("Cancel")
    assert not (ui.profile().get("plan") or {}).get("topics")
    click("Library")
    expect(page.locator(".subject-group")).to_have_count(4)
    expect(page.locator(".topic-group")).to_have_count(4)
    expect(page.locator(".lesson-row")).to_have_count(len(LESSONS))
    head = page.locator(".subject-heading").first
    head.click()
    expect(head).to_have_attribute("aria-expanded", "false")
    head.click()
    page.get_by_role("searchbox").fill("Heme and oxygen binding")
    page.locator(".lesson-row").first.click()
    page.evaluate("window.scrollTo(0, 1000)")
    expect(ui.button("Exit lesson")).to_be_in_viewport()
    page.keyboard.press("Escape")
    expect(page.get_by_role("searchbox")).to_have_value("Heme and oxygen binding")
    assert not ui.profile()["read"]
    page.locator(".lesson-row").first.click()
    click("Practice this lesson")
    page.keyboard.press("a")
    chosen = ui.profile()["session"]
    page.keyboard.press("Escape")
    expect(modal).to_contain_text("unchecked choice")
    page.keyboard.press("Escape")
    expect(modal).not_to_be_visible()
    assert ui.profile()["session"] == chosen
    click("Check answer")
    click("Read lesson", False)
    page.keyboard.press("Escape")
    expect(page.locator(".feedback")).to_be_visible()
    click("Next question")
    click("End lesson practice")
    click("Keep practicing")
    click("Save & exit")
    click("End lesson practice")
    modal.get_by_role("button", name="End lesson practice", exact=True).click()
    expect(ui.button("Start practice")).to_be_visible()
    assert len(ui.profile()["log"]) == 1
    click("Start practice")
    click("Save & exit")
    paused = ui.profile()["session"]
    click("Library")
    page.locator(".lesson-row").first.click()
    click("Exit lesson")
    expect(page.locator(".library")).to_be_visible()
    assert ui.profile()["session"] == paused
    page.reload(wait_until="networkidle")
    assert ui.profile()["session"] == paused
    ui.close()
    print(
        "Lesson groups, exit, cancellation, checked history and paused sessions passed.",
        flush=True,
    )


def library_transfer(browser, url):
    """Exercise both local library dialogs with a disposable native bridge."""
    ui = Session(browser, url)
    page = ui.page
    page.set_viewport_size({"width": 760, "height": 630})
    ui.click("Progress")
    expect(ui.button("Import library")).to_have_count(0)
    page.add_init_script("""(() => {
      const raw=JSON.stringify({version:1,items:[{
        id:'LX'+'9'.repeat(20),lessonId:'chem-glucose',stem:'Sample?',
        options:['A','B','C','D'],explanation:'Sample answer.'
      }],figures:{}})
      if(sessionStorage.getItem('ready')==='yes')window.fieldbookLibrary={
        bank:async()=>raw,
        image:async()=>null
      }
      window.fieldbookTransfer={
        status:async()=>({count:sessionStorage.getItem('ready')==='yes'?1:2,legacy:true}),
        inspect:async pw=>pw==='bad-password'?{error:true}:{raw,count:1,books:0,images:0},
        cancel:async()=>({ok:true}),
        activate:async()=>{sessionStorage.setItem('ready','yes');return {ok:true}},
        save:async (_,includeBooks)=>({ok:true,count:2,images:1,books:includeBooks?3:0})
      }
    })()""")
    page.reload(wait_until="networkidle")
    ui.click("Progress")
    ui.click("Export library")
    popup = page.get_by_role("dialog")
    expect(popup.get_by_role("checkbox")).not_to_be_checked()
    ui.screen("transfer-export")
    popup.get_by_label("New password").fill("sample test password")
    popup.get_by_label("Confirm password").fill("mismatch sample")
    ui.click("Choose save location")
    expect(popup.get_by_role("alert")).to_contain_text("do not match")
    popup.get_by_label("Confirm password").fill("sample test password")
    ui.click("Choose save location")
    expect(page.get_by_text("Encrypted library exported.", exact=False)).to_be_visible()
    ui.click("Import library")
    ui.screen("transfer-import")
    popup.get_by_label("Library password").fill("bad-password")
    ui.click("Choose library file")
    expect(popup.get_by_role("alert")).to_contain_text("Import failed")
    popup.get_by_label("Library password").fill("sample test password")
    ui.click("Choose library file")
    expect(popup).to_contain_text("Use this library?")
    expect(popup).to_contain_text("0 practice questions match")
    expect(popup).to_contain_text("only questions from this library")
    expect(popup).to_contain_text("no available practice questions or mock exams")
    ui.screen("transfer-preview")
    ui.click("Cancel")
    assert not page.evaluate("sessionStorage.getItem('ready')")
    ui.click("Import library")
    popup.get_by_label("Library password").fill("sample test password")
    ui.click("Choose library file")
    ui.click("Use library and reload")
    expect(page.get_by_text("No library practice questions available")).to_be_visible()
    expect(ui.button("Start practice")).to_have_count(0)
    ui.click("Check library")
    expect(page.locator("#study-library")).to_be_focused()
    expect(page.locator("#study-library")).to_be_in_viewport()
    assert page.evaluate("sessionStorage.getItem('ready')") == "yes"
    ui.click("Exams")
    expect(page.locator("#mock-form")).to_have_count(0)
    expect(page.get_by_text("No complete mock exam", exact=False)).to_be_visible()
    ui.click("Library")
    expect(page.locator(".lesson-row")).to_have_count(len(LESSONS))
    page.locator(".lesson-row").first.click()
    expect(page.locator("article .example")).to_be_visible()
    expect(ui.button("Practice this lesson")).to_have_count(0)
    expect(page.get_by_text("Check your recall")).to_have_count(0)
    ui.click("Exit lesson")
    ui.click("Custom practice")
    expect(
        page.get_by_text("No library practice questions available.", exact=True)
    ).to_be_visible()
    ui.click("Study tools")
    expect(page.get_by_text("No recall exercises", exact=False)).to_be_visible()
    assert "sample test password" not in page.evaluate("JSON.stringify(localStorage)")
    ui.close()
    print("Library import, cancel, failure, activation and export passed.", flush=True)


def bank_switch(browser, url):
    """A missing public bank must not erase or present historical answers."""
    ui = Session(browser, url)
    p = ui.page
    p.add_init_script("""(() => {
      const state=sessionStorage.getItem('source')
      window.fieldbookLibrary={
        bank:async()=>{
          if(state==='error')throw Error('Unavailable')
          if(state==='invalid')return 'invalid'
          return null
        },
        image:async()=>null
      }
      window.fieldbookTransfer={status:async()=>state==='locked'?{locked:true}:{count:0}}
    })()""")
    p.reload(wait_until="networkidle")
    ui.click("Exams")
    expect(p.locator("#mock-form option")).to_have_count(2)
    ui.click("Start mock exam")
    ui.click("Save & exit")
    state = ui.profile()
    for source in ("locked", "invalid", "error"):
        p.evaluate("v=>sessionStorage.setItem('source',v)", source)
        p.reload(wait_until="networkidle")
        expect(p.get_by_text("Session unavailable")).to_be_visible()
        expect(ui.button("Resume practice")).to_have_count(0)
        ui.click("Exams")
        expect(p.locator("#mock-form")).to_have_count(0)
        assert ui.profile() == state
    p.evaluate("sessionStorage.removeItem('source')")
    p.reload(wait_until="networkidle")
    ui.click("Exams")
    expect(p.locator("#mock-form option")).to_have_count(2)
    ui.click("Resume mock exam")
    assert ui.profile()["session"]["deadline"] == state["session"]["deadline"]
    assert ui.profile()["session"]["items"] == state["session"]["items"]
    ui.close()
    print("Library availability and preserved public exam history passed.", flush=True)
