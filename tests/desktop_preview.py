"""End-to-end checks in fresh, isolated Chromium profiles using a production build.

Run after npm run build with Playwright installed. PW_CHANNEL=chrome uses an
installed Chrome. Pass a portable .html path to repeat the suite offline.
"""

import json
import os
import re
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "tests/output"
OUT.mkdir(exist_ok=True)
KEY = "mls-fieldbook.profile.v1"


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Session:
    def __init__(self, browser, url, clock=False):
        self.errors = []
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
    for i in range(2, 17):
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
            dict(
                name="MLS-Fieldbook-progress.json",
                mimeType="application/json",
                buffer=data,
            )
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
            has_text=re.compile("^" + re.escape(term), re.I)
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
    expect(p.locator(".topic-row[aria-pressed=true]")).to_have_count(25)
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


def run(browser, url):
    selected = os.getenv("PW_TEST", "").split()
    if not selected or "study" in selected:
        backup = study(browser, url)
        restore(browser, url, backup)
    for test in [lessons, drills, timed]:
        if not selected or test.__name__ in selected:
            test(browser, url)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PW_CHANNEL") or None)
        try:
            if len(sys.argv) > 1:
                run(browser, Path(sys.argv[1]).resolve().as_uri())
            else:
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
