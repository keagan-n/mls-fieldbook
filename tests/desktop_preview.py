"""End-to-end checks in fresh, isolated Chromium profiles using a production build.

Run after npm run build with Playwright installed. PW_CHANNEL=chrome uses an
installed Chrome. Desktop integration is tested separately in Electron.
"""

import json
import os
import re
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "tests/output"
OUT.mkdir(exist_ok=True)
KEY = "mls-fieldbook.profile.v1"
LESSONS = json.loads((ROOT / "app/generated.json").read_text(encoding="utf-8"))[
    "lessons"
]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Session:
    def __init__(self, browser, url, clock=False):
        self.errors = []
        self.mock_clock = clock
        self.page = page = browser.new_page(
            viewport={"width": 1320, "height": 900}, accept_downloads=True
        )
        page.set_default_timeout(9000)
        page.on(
            "pageerror",
            lambda e: self.errors.append(str(e)) or print(e.stack, flush=True),
        )
        page.on(
            "request",
            lambda r: (
                self.errors.append("Unexpected request " + r.url[:70])
                if not r.url.startswith((url, "data:", "blob:"))
                else None
            ),
        )
        if clock:
            page.clock.install()
        page.goto(url, wait_until="networkidle")
        self.button("Start practice").first.wait_for()

    def button(self, label, exact=True):
        return self.page.get_by_role("button", name=label, exact=exact)

    def click(self, label, exact=True):
        self.button(label, exact).first.click()

    def screen(self, name, full=False):
        self.page.evaluate("() => document.fonts.ready")
        if not self.mock_clock:
            self.page.evaluate(
                "() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))"
            )
        self.page.screenshot(
            path=OUT / f"{name}.png", full_page=full, animations="disabled"
        )

    def sizes(self, name):
        for w in [390, 760, 1024, 1320]:
            self.page.set_viewport_size({"width": w, "height": 850})
            assert self.page.evaluate(
                "document.documentElement.scrollWidth<=innerWidth"
            ), (w, name)
            if w in (760, 390):
                self.screen(f"{name}-{w}")

    def profile(self):
        return self.page.evaluate("key=>JSON.parse(localStorage.getItem(key))", KEY)

    def close(self):
        assert not self.errors, self.errors
        self.page.close()


def study(browser, url):
    ui = Session(browser, url)
    p = ui.page
    click, button = ui.click, ui.button
    choices = p.locator(".section-options input:checked")
    expect(choices).to_have_count(3)
    ui.screen("dashboard")
    ui.sizes("dashboard")
    click("Select all")
    expect(choices).to_have_count(7)
    click("Clear all")
    expect(button("Start practice")).to_be_disabled()
    p.get_by_label("Chemistry", exact=True).check()
    click("ASCP MLS")
    ui.screen("goal")
    p.locator("input[type=date]").fill("2027-06-19")
    click("Save preferences")
    p.reload(wait_until="networkidle")
    expect(choices).to_have_count(1)
    assert ui.profile()["plan"]["examDate"] == "2027-06-19"
    assert ui.profile()["plan"]["subjects"] == ["Chemistry"]
    click("Start practice")
    expect(button("Check answer")).to_be_disabled()
    ui.screen("case")
    p.keyboard.press("b")
    p.get_by_text("I’m unsure", exact=True).click()
    click("Save case")
    click("Check answer")
    ui.screen("feedback", True)
    ui.sizes("feedback")
    expect(p.locator(".answer-key")).to_be_visible()
    p.get_by_text("Add a review note").click()
    p.locator("textarea").fill("Remember the denominator.")
    click("Read lesson", False)
    ui.screen("linked-lesson")
    expect(p.locator("article")).to_be_visible()
    click("Back to question")
    expect(p.locator(".answer-key")).to_be_visible()
    click("Save & exit")
    ui.screen("resume")
    p.reload(wait_until="networkidle")
    click("Resume practice")
    click("Next question")
    expect(p.get_by_text("Question 2", exact=True)).to_be_visible()
    click("Save & exit")
    click("Change sections")
    click("Select all")
    click("Save sections")
    expect(p.get_by_text("All seven sections", exact=True)).to_be_visible()
    click("Resume practice")
    for _ in range(2, 17):
        p.keyboard.press("a")
        click("Check answer")
        click("Next question")
    expect(p.get_by_text("Question 17", exact=True)).to_be_visible()
    p.keyboard.press("d")
    click("Finish & review")
    click("Go back")
    click("Finish & review")
    click("Finish practice")
    ui.screen("results", True)
    assert len(ui.profile()["log"]) == 16
    click("Unsure")
    expect(p.locator(".result-list>.result")).to_have_count(1)
    p.locator(".result-list>.result>summary").click()
    p.locator(".result-list .feedback .text").first.click()
    click("Back to Continuous practice results")
    expect(p.locator(".results .chips [aria-pressed=true]")).to_have_text("Unsure")
    expect(p.locator(".result-list .result[open]")).to_have_count(1)
    click("Done reviewing")
    click("Progress")
    ui.screen("progress", True)
    click("Review & notes")
    click("Unsure · 1")
    ui.screen("review")
    click("Read lesson")
    expect(p.locator("article h1")).to_be_visible()
    click("Back to review queue")
    expect(button("Unsure · 1")).to_have_attribute("aria-pressed", "true")
    click("Notes · 1")
    expect(p.get_by_text("Remember the denominator.")).to_be_visible()
    click("Overview")
    with p.expect_download() as data:
        click("Export progress")
    backup = data.value.path().read_bytes()
    state = json.loads(backup)
    assert (
        len(state["log"]) == 16
        and state["log"][0]["unsure"]
        and state["plan"]["subjects"][0] == "Chemistry"
    )
    ui.close()
    print(
        "Continuous study, recovery, notes, lesson return and export passed.",
        flush=True,
    )
    return backup


def restore(browser, url, backup):
    ui = Session(browser, url)
    p = ui.page
    ui.click("Progress")
    file = p.locator("input[type=file]")

    def load(data):
        file.set_input_files(
            {
                "name": "MLS-Fieldbook-progress.json",
                "mimeType": "application/json",
                "buffer": data,
            }
        )

    load(b'{"bad":"backup"}')
    expect(p.get_by_role("alert")).to_be_visible()
    assert len(ui.profile()["log"]) == 0
    load(backup)
    ui.click("Cancel")
    assert len(ui.profile()["log"]) == 0
    load(backup)
    p.locator("dialog").get_by_role("button", name="Restore backup").click()
    expect(p.get_by_text("What to revisit")).to_be_visible()
    p.reload(wait_until="networkidle")
    assert ui.profile()["log"] == json.loads(backup)["log"]
    ui.close()
    print("Backup validation, cancel and restore passed.", flush=True)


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
    click = ui.click
    click("Start with a lesson")
    expect(p.locator("article")).to_be_visible()
    click("All lessons")
    ui.screen("library")

    def open_lesson(term):
        p.get_by_role("searchbox").fill(term)
        p.locator(".lesson-row").filter(
            has_text=re.compile("^" + re.escape(term), re.IGNORECASE)
        ).first.click()

    open_lesson("Acid–base disorders")
    p.locator(".lab-example").scroll_into_view_if_needed()
    p.get_by_label("PaCO₂", exact=True).focus()
    p.keyboard.press("End")
    expect(p.locator(".takeaway")).to_contain_text("respiratory acidosis")
    ui.screen("acid")
    click("Mark as read")
    click("Practice this lesson")
    for i in range(3):
        p.keyboard.press("a")
        click("Check answer")
        if i < 2:
            click("Next question")
    ui.screen("next-lesson", True)
    click("Next lesson")
    expect(p.locator("article h1")).to_contain_text("Filtration")
    click("Practice this lesson")
    p.keyboard.press("c")
    click("Check answer")
    click("Finish & review")
    click("Done reviewing")
    click("Library")
    open_lesson("Antibody identification panels")
    p.locator(".lab-example").scroll_into_view_if_needed()
    click("Insufficient evidence")
    expect(p.locator(".takeaway")).to_contain_text("Correct")
    click("Reveal two more cells")
    click("Anti-E")
    expect(p.locator(".takeaway")).to_contain_text("Correct")
    ui.screen("panel")
    click("All lessons")
    open_lesson("CBC accuracy and red cell indices")
    p.locator(".lab-example").scroll_into_view_if_needed()
    p.get_by_label("RBC count", exact=True).focus()
    p.keyboard.press("End")
    ui.screen("indices")
    expect(p.locator(".indices")).to_contain_text("67.5 fL")
    ui.sizes("indices")
    click("All lessons")
    open_lesson("Quality control")
    p.locator("#run-value").scroll_into_view_if_needed()
    ui.screen("plot")
    p.locator("#run-value").focus()
    p.keyboard.press("Home")
    expect(p.get_by_text("Reject. The last result", exact=False)).to_be_visible()
    ui.close()
    print("Guided lesson practice and interactive examples passed.", flush=True)


def drills(browser, url):
    ui = Session(browser, url)
    p = ui.page
    click = ui.click
    click("Library")
    click("Study tools")
    for index, deck in enumerate(
        ["Concept recall", "Calculations", "Reference ranges"]
    ):
        click(deck, False)
        click("3")
        click("Start 3 exercises")
        for i in range(3):
            if not index:
                click("Reveal explanation")
                click("Review again" if i == 0 else "I recalled it")
            else:
                if i == 0:
                    for inp in p.locator("input[type=number]").all():
                        inp.fill("1")
                    click("Check answer")
                    ui.screen("math" if index == 1 else "ranges")
                    click("Read lesson", False)
                    expect(p.locator("article h1")).to_be_visible()
                    click("Back to exercises")
                    expect(p.locator(".explained")).to_be_visible()
                    expect(p.locator(".drills input[type=number]").first).to_have_value(
                        "1"
                    )
                else:
                    click("I don’t know yet")
                click("See results" if i == 2 else "Next exercise")
        if index == 1:
            click("Keep practicing")
            expect(p.get_by_text("Exercise 1 of 3", exact=True)).to_be_visible()
            click("Save & exit")
        else:
            click("Done")
    assert len(ui.profile()["drills"]) == 9
    assert not ui.profile()["log"]
    ui.close()
    print("Independent recall, calculations and reference drills passed.", flush=True)


def timed(browser, url):
    ui = Session(browser, url, clock=True)
    p = ui.page
    click, button = ui.click, ui.button
    click("Library")
    click("Custom practice")
    click("Chemistry")
    click("Select all")
    chemistry = sum(l["area"] == "Chemistry" for l in LESSONS)
    expect(p.locator(".topic-row[aria-pressed=true]")).to_have_count(chemistry)
    click("Clear selection")
    click("Acid–base disorders", False)
    click("Filtration and electrolytes", False)
    click("Timed practice")
    p.locator("#size").fill("2")
    p.locator("#size").press("Enter")
    ui.screen("selected")
    ui.sizes("selected")
    click("Start session")
    expect(button("Next case")).to_be_disabled()
    click("Calculator")
    for k in ["2", "+", "2", "5", "√", "×", "4", "="]:
        p.locator(".digits").get_by_role("button", name=k, exact=True).click()
    expect(p.locator("output")).to_contain_text("28")
    p.keyboard.press("Escape")
    click("Flag for review")
    p.keyboard.press("a")
    click("Next case")
    assert not ui.profile()["log"]
    assert not p.locator(".feedback").count()
    p.keyboard.press("b")
    click("Review answers")
    click("1 flagged")
    click("Case 1, flagged")
    p.keyboard.press("c")
    click("Review answers")
    click("Submit session")
    click("Changed")
    expect(p.locator(".result-list .result")).to_have_count(1)
    ui.screen("timed-results", True)
    assert len(ui.profile()["log"]) == 2
    click("Done reviewing")
    click("Exams")
    ui.screen("exams")
    click("Exam guide")
    expect(p.locator("dialog")).to_contain_text("150 minutes")
    click("Close")
    click("Choose practice exam")
    ui.screen("exam")
    click("Start 150-minute exam")
    ui.screen("exam-case")
    expect(button("Next case")).to_be_disabled()
    expect(p.get_by_role("timer")).to_have_text(re.compile(r"02:(30:00|29:[45]\d)"))
    click("Flag for review")
    p.keyboard.press("a")
    click("Next case")
    click("Save & exit")
    click("Resume practice")
    expect(p.get_by_text("Case 2 of 100")).to_be_visible()
    p.clock.fast_forward(9010000)
    expect(p.locator(".results")).to_contain_text("99 unanswered")
    assert len(ui.profile()["log"]) == 3
    click("Done reviewing")
    click("ASCP MLS")
    click("AMT MLS")
    click("Save preferences")
    click("Exams")
    click("Choose practice exam")
    click("Start 210-minute exam")
    expect(button("Calculator")).to_have_count(0)
    expect(p.get_by_text("Case 1 of 210")).to_be_visible()
    assert len(ui.profile()["session"]["items"]) == 210
    expect(p.get_by_role("timer")).to_have_text(re.compile(r"03:(30:00|29:[45]\d)"))
    click("Save & exit")
    p.clock.fast_forward(12610000)
    expect(p.get_by_role("heading", name="Progress", exact=True)).to_be_visible()
    assert ui.profile()["recent"][0]["expired"]
    ui.close()
    print(
        "Custom builder, calculator, timed review, exam formats and expiry passed.",
        flush=True,
    )


def extensions(browser, url):
    ui = Session(browser, url)
    p = ui.page
    click = ui.click
    click("Library")
    fig = p.locator(".lab-example")

    def lesson(lesson_id):
        title = next(row["title"] for row in LESSONS if row["id"] == lesson_id)
        p.get_by_role("searchbox").fill(title)
        p.locator(".lesson-row").filter(has_text=title).first.click()
        expect(p.locator("article h1")).to_have_text(title)
        expect(p.locator(".related-lessons")).to_contain_text("Review the basics")
        fig.scroll_into_view_if_needed()

    def capture(name):
        fig.evaluate("(el) => el.scrollIntoView({block:'center'})")
        ui.screen(name)
        for width in [390, 760, 1024, 1320]:
            p.set_viewport_size({"width": width, "height": 850})
            fig.evaluate("(el) => el.scrollIntoView({block:'center'})")
            assert fig.evaluate("(el) => el.scrollWidth<=el.clientWidth"), (name, width)
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if width in (390, 760):
                ui.screen(f"{name}-{width}")
        p.set_viewport_size({"width": 1320, "height": 900})

    lesson("chem-affinity")
    expect(fig.locator(".takeaway")).to_contain_text("50% saturation")
    fig.get_by_label("P₅₀", exact=True).focus()
    p.keyboard.press("Home")
    expect(fig.locator(".takeaway")).to_contain_text("higher affinity")
    click("Show the reference midpoint")
    expect(fig.locator(".takeaway")).to_contain_text("50% saturation")
    fig.get_by_label("P₅₀", exact=True).focus()
    for _ in range(5):
        p.keyboard.press("ArrowRight")
    fig.locator("figcaption").click()
    capture("affinity")
    p.locator(".related-lessons .save-lesson").click()
    assert ui.profile()["readingList"] == ["chem-integrity"]
    p.locator(".related-lessons button").first.click()
    expect(p.locator(".related-lessons")).to_contain_text("Go deeper")
    click("All lessons")
    lesson("heme-separation")
    click("S")
    expect(fig.locator(".takeaway")).to_contain_text("Check the acid result")
    click("D or G")
    expect(fig.locator(".takeaway")).to_contain_text("Correct")
    capture("band-patterns")
    click("Try the other pattern")
    expect(fig.locator(".takeaway")).to_have_count(0)
    click("S")
    expect(fig.locator(".takeaway")).to_contain_text("Correct")
    click("All lessons")
    lesson("blood-plasma-exchange")
    expect(fig.locator(".takeaway")).to_contain_text("37% remains")
    fig.get_by_role("slider").focus()
    for _ in range(10):
        p.keyboard.press("ArrowRight")
    expect(fig.locator(".takeaway")).to_contain_text("14% remains")
    fig.locator("figcaption").click()
    capture("exchange")
    click("Practice this lesson")
    expect(p.locator(".tools")).to_contain_text("Blood banking")
    expect(p.locator(".info")).to_contain_text("Lesson practice")
    p.keyboard.press("b")
    click("Check answer")
    click("Save lesson")
    assert ui.profile()["readingList"] == ["chem-integrity", "blood-plasma-exchange"]
    click("Save & exit")
    click("View list")
    p.get_by_role("dialog").locator(".open-listed").last.click()
    expect(p.locator("article h1")).to_contain_text("Plasma exchange")
    ui.close()
    print(
        "Linked lessons, oxygen and exchange models, band interpretation and saving feedback passed.",
        flush=True,
    )


def reading(browser, url):
    ui = Session(browser, url)
    p = ui.page
    click = ui.click
    dialog = p.get_by_role("dialog")
    names = [
        "Acid–base disorders",
        "CBC accuracy and red cell indices",
        "Antibody identification panels",
        "Quality control",
    ]
    ids = ["chem-acid", "heme-indices", "blood-panels", "ops-qc"]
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
    search.fill("no-topic-like-this")
    expect(dialog).to_contain_text("No topics match")
    click("Show all topics")
    ui.screen("topics")
    names = [
        "Acid–base disorders",
        "CBC accuracy and red cell indices",
        "Antibody identification panels",
    ]
    ids = ["chem-acid", "heme-indices", "blood-panels"]
    for title in names:
        search.fill(title)
        dialog.get_by_role("checkbox", name=title, exact=True).check()
    click("Selected · 3")
    expect(dialog.get_by_role("checkbox")).to_have_count(3)
    ui.screen("topic-picks")
    ui.sizes("topic-picks")
    p.set_viewport_size({"width": 760, "height": 560})
    assert dialog.evaluate("e=>e.scrollWidth<=e.clientWidth")
    p.set_viewport_size({"width": 1320, "height": 900})
    click("Use 3 topics")
    expect(p.locator(".topic-cards button")).to_have_count(3)
    p.reload(wait_until="networkidle")
    assert ui.profile()["plan"]["topics"] == ids
    ui.screen("focused")
    click("Exams")
    expect(p.locator(".exams")).to_contain_text("Acid–base disorders")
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
    p.locator(".lab-example").scroll_into_view_if_needed()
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


def run(browser, url):
    selected = os.getenv("PW_TEST", "").split()
    if not selected or "study" in selected:
        backup = study(browser, url)
        restore(browser, url, backup)
    for test in [
        reading,
        topics,
        lessons,
        extensions,
        drills,
        timed,
        curriculum,
        updates,
    ]:
        if not selected or test.__name__ in selected:
            test(browser, url)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PW_CHANNEL") or None)
        try:
            with ThreadingHTTPServer(
                ("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "dist"))
            ) as server:
                threading.Thread(target=server.serve_forever, daemon=True).start()
                try:
                    run(browser, f"http://127.0.0.1:{server.server_port}/")
                finally:
                    server.shutdown()
        finally:
            browser.close()
