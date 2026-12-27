import json

from playwright.sync_api import expect

from .session import LESSONS, Session


def reading(browser, url):
    ui = Session(browser, url)
    p = ui.page
    click = ui.click
    dialog = p.get_by_role("dialog")
    names = [
        "Transmittance and absorbance",
        "Heme and oxygen binding",
        "Antibody chains and binding sites",
        "Mean, median and mode",
    ]
    ids = ["book-photometry", "book-heme", "book-antibody", "book-center"]
    search = dialog.get_by_role("searchbox", name="Search lessons")

    def queue(title):
        search.fill(title)
        dialog.get_by_role("checkbox", name=title, exact=True).check()

    click("Add lessons")
    expect(search).to_be_focused()
    queue(names[3])
    p.keyboard.press("Escape")
    assert not ui.profile().get("readingList")
    click("Add lessons")
    for title in names[:3]:
        queue(title)
    click("Selected · 3")
    ui.screen("reading-add")
    ui.sizes("reading-add")
    click("Add 3 lessons")
    expect(p.locator(".shelf-cards button")).to_have_count(3)
    ui.sizes("reading-home")
    p.set_viewport_size({"width": 1320, "height": 993})
    ui.screen("reading-home")
    click("View list")
    ui.screen("reading-list")
    ui.sizes("reading-list")
    click("Move " + names[2] + " up")
    expect(dialog.locator("li").nth(1)).to_contain_text(names[2])
    click("Move " + names[2] + " down")
    click("Done")
    p.reload(wait_until="networkidle")
    assert ui.profile()["readingList"] == ids[:3]
    click("Start practice")
    p.keyboard.press("c")
    chosen = ui.profile()["session"]
    expect(ui.button("Save lesson")).to_have_count(0)
    click("Reading list · 3")
    dialog.get_by_role("button", name="Add lessons", exact=True).click()
    search.fill(names[0])
    expect(dialog.get_by_role("checkbox", name=names[0], exact=True)).to_be_disabled()
    queue(names[3])
    click("Add 1 lesson")
    assert ui.profile()["session"] == chosen
    assert ui.profile()["readingList"] == ids
    click("Reading list · 4")
    dialog.locator(".open-listed").last.click()
    expect(p.locator("article h1")).to_have_text(names[3])
    expect(p.locator(".chapters h3")).to_have_text("Reading list")
    click("Back to question")
    assert ui.profile()["session"] == chosen
    click("Check answer")
    answered = ui.profile()["session"]
    assert len(ui.profile()["log"]) == 1
    p.wait_for_function("""()=>{
        const key=document.querySelector('.answer-key')?.getBoundingClientRect()
        const footer=document.querySelector('.workspace .actions')?.getBoundingClientRect()
        return key && footer && key.top>=0 && key.bottom<=footer.top
    }""")
    ui.screen("reading-feedback")
    click("Reading list · 4")
    ui.screen("reading-question")
    click("Remove " + names[3])
    click("Back to question")
    assert ui.profile()["readingList"] == ids[:3]
    assert ui.profile()["session"] == answered
    if ui.button("Save lesson").count():
        click("Save lesson")
        assert len(ui.profile()["readingList"]) == 4
        click("On reading list")
    click("Reading list · 3")
    dialog.locator(".open-listed").first.click()
    expect(p.locator(".chapters h3")).to_have_text("Reading list")
    ui.screen("reading-lesson")
    click("Mark as read")
    click("Practice this lesson")
    for i in range(3):
        p.keyboard.press("a")
        click("Check answer")
        if i < 2:
            click("Next question")
    click("Next lesson")
    expect(p.locator("article h1")).to_have_text(names[1])
    click("Add lessons")
    queue(names[3])
    click("Add 1 lesson")
    expect(p.locator(".chapters h3")).to_have_text("Reading list")
    assert ui.profile()["readingList"] == ids
    click("Back to question")
    click("Save & exit")
    expect(p.locator(".reading-shelf")).to_contain_text("1 of 4 read")
    assert len(ui.profile()["log"]) == 4
    assert len(ui.profile()["session"]["stream"]["subjects"]) == 3
    click("Progress")
    with p.expect_download() as data:
        click("Export progress")
    backup = json.loads(data.value.path().read_bytes())
    assert backup["readingList"] == ids
    ui.close()
    print(
        "Reading list, reorder, add from practice, exact question return, lesson sequence and export passed.",
        flush=True,
    )


def topics(browser, url):
    ui = Session(browser, url)
    p = ui.page
    click = ui.click
    click("Choose topics")
    dialog = p.get_by_role("dialog")
    initial = sum(
        l["area"] in {"Chemistry", "Hematology", "Blood banking"} for l in LESSONS
    )
    expect(dialog.get_by_role("checkbox")).to_have_count(initial)
    dialog.get_by_role("button", name="Select all", exact=True).click()
    expect(ui.button(f"Use {initial} topics")).to_be_enabled()
    click("Clear")
    expect(ui.button("Use 0 topics")).to_be_disabled()
    search = p.get_by_role("searchbox", name="Search topics")
    # Search matches substrings across words, including "topic" in "ectopic".
    search.fill("zzunmatchedfieldbookterm")
    expect(dialog).to_contain_text("No topics match")
    click("Show all topics")
    ui.screen("topics")
    names = [
        "Transmittance and absorbance",
        "Heme and oxygen binding",
        "Antibody chains and binding sites",
    ]
    ids = ["book-photometry", "book-heme", "book-antibody"]
    for title in names:
        search.fill(title)
        dialog.get_by_role("checkbox", name=title, exact=True).check()
    click("Selected · 3")
    expect(dialog.get_by_role("checkbox")).to_have_count(3)
    ui.screen("topic-picks")
    ui.sizes("topic-picks")
    for width, height in ((390, 820), (760, 620), (1200, 780)):
        p.set_viewport_size({"width": width, "height": height})
        assert dialog.evaluate(
            """e => e.querySelector('.topic-confirm').getBoundingClientRect().bottom
              <= e.getBoundingClientRect().bottom + 1"""
        ), "Topic actions should remain visible while scrolling the options"
    p.set_viewport_size({"width": 760, "height": 560})
    assert dialog.evaluate("e=>e.scrollWidth<=e.clientWidth")
    p.set_viewport_size({"width": 1320, "height": 900})
    click("Use 3 topics")
    expect(p.locator(".topic-cards button")).to_have_count(3)
    p.reload(wait_until="networkidle")
    assert ui.profile()["plan"]["topics"] == ids
    ui.screen("focused")
    expect(p.locator(".topic-cards")).to_contain_text("Transmittance and absorbance")
    click("Library")
    click("Study tools")
    ui.screen("tools")
    click("Concept recall", False)
    expect(ui.button("My topics")).to_have_attribute("aria-pressed", "true")
    expect(p.locator(".setup")).to_contain_text("3 available")
    click("Back")
    click("Study")
    click("Start with a lesson")
    expect(p.locator("article h1")).to_have_text(names[0])
    expect(p.locator(".chapters h3")).to_have_text("Your topics")
    ui.screen("topic-lesson")
    p.locator(".example").scroll_into_view_if_needed()
    ui.screen("topic-example")
    walkthrough = p.locator("article .walkthrough")
    assert walkthrough.locator("li").count() >= 3
    walkthrough.evaluate("el => el.scrollIntoView({block:'center'})")
    ui.screen("walkthrough")
    p.get_by_text("Reveal explanation", exact=True).click()
    p.locator(".lesson-actions").scroll_into_view_if_needed()
    ui.screen("topic-recall")
    click("Practice this lesson")
    for i in range(3):
        p.keyboard.press("a")
        if i == 0:
            p.get_by_text("I’m unsure", exact=True).click()
        click("Check answer")
        if i == 0:
            ui.screen("lesson-feedback")
            click("Read lesson", False)
            click("Back to question")
            expect(p.locator(".feedback")).to_be_visible()
        if i < 2:
            click("Next question")
    click("Next lesson")
    expect(p.locator("article h1")).to_have_text(names[1])
    click("Practice this lesson")
    for i in range(3):
        p.keyboard.press("b")
        click("Check answer")
        if i < 2:
            click("Next question")
    click("Next lesson")
    expect(p.locator("article h1")).to_have_text(names[2])
    click("Practice this lesson")
    p.keyboard.press("c")
    click("Check answer")
    click("Save & exit")
    click("Edit topics")
    click("To revisit", False)
    expect(dialog.get_by_role("checkbox", name=names[0])).to_be_checked()
    click("Clear")
    dialog.get_by_role("checkbox", name=names[0]).check()
    click("Use 1 topic")
    click("Resume practice")
    expect(p.locator(".feedback")).to_be_visible()
    click("Next question")
    assert ui.profile()["session"]["stream"]["topics"] == [ids[0]]
    assert len(ui.profile()["log"]) == 7
    expect(p.locator(".tools")).to_contain_text("Chemistry")
    click("Save & exit")
    click("Use whole sections")
    assert ui.profile()["plan"]["topics"] == []
    assert len(ui.profile()["plan"]["subjects"]) == 3
    click("Finish & review")
    click("Done reviewing")
    click("Progress")
    ui.screen("focus-progress")
    click("Study")
    click("Choose topics")
    click("To revisit", False)
    expect(dialog.get_by_role("checkbox", name=names[0])).to_be_visible()
    click("Close")
    ui.close()
    print(
        "Topic selection, saved focus, reading order, in-session edits and section reset passed.",
        flush=True,
    )
