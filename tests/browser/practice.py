import json
import re

from playwright.sync_api import expect

from .session import KEY, LESSONS, Session


def study(browser, url):
    ui = Session(browser, url)
    p = ui.page
    click, button = ui.click, ui.button
    choices = p.locator(".section-options input:checked")
    expect(choices).to_have_count(3)
    ui.screen("dashboard")
    ui.sizes("dashboard")
    click("Select all")
    expect(choices).to_have_count(4)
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
    expect(p.locator("input[type=file]")).to_have_count(0)
    ui.screen("case")
    p.keyboard.press("b")
    p.get_by_text("I’m unsure", exact=True).click()
    click("Save case")
    click("Check answer")
    expect(p.locator("input[type=file]")).to_have_count(0)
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
    expect(p.get_by_text("All available sections", exact=True)).to_be_visible()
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
    restore(browser, url, backup)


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


def recovery(browser, url):
    """An unreadable profile must survive practice, export and restart."""
    ui = Session(browser, url)
    page = ui.page
    original = '{"version":1,"log":['
    page.evaluate("([key, value]) => localStorage.setItem(key, value)", [KEY, original])
    page.reload()
    warning = page.get_by_role("alert")
    expect(warning).to_contain_text("Automatic saving is off")
    launcher = ui.button("ASCP MLS")
    launcher.focus()
    page.keyboard.press("Enter")
    dialog = page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    close = dialog.get_by_role("button", name="Close", exact=True)
    expect(close).to_be_focused()
    page.keyboard.press("Tab")
    expect(dialog.get_by_role("button", name="ASCP MLS")).to_be_focused()
    page.keyboard.press("Shift+Tab")
    expect(close).to_be_focused()
    page.keyboard.press("Escape")
    expect(dialog).to_be_hidden()
    expect(launcher).to_be_focused()
    ui.click("Start practice")
    page.keyboard.press("a")
    ui.click("Check answer")
    ui.click("Pause & exit")
    ui.click("Progress")
    with page.expect_download() as data:
        ui.click("Export progress")
    assert len(json.loads(data.value.path().read_bytes())["log"]) == 1
    page.reload()
    expect(warning).to_contain_text("Automatic saving is off")
    assert page.evaluate("key => localStorage.getItem(key)", KEY) == original
    downloads = []
    page.on("download", lambda download: downloads.append(download))
    ui.click("Start fresh")
    ui.click("Reset progress")
    expect(warning).to_have_count(0)
    expect(ui.button("Start practice").first).to_be_visible()
    assert ui.profile()["log"] == []
    assert not downloads
    ui.close()
    print(
        "Keyboard focus, protected storage and temporary progress export passed.",
        flush=True,
    )


def drills(browser, url):
    ui = Session(browser, url)
    click = ui.click
    click("Library")
    click("Study tools")
    expect(ui.button("Calculations", False)).to_have_count(0)
    expect(ui.button("Reference ranges", False)).to_have_count(0)
    click("Concept recall", False)
    click("3")
    click("Start 3 exercises")
    for i in range(3):
        click("Reveal explanation")
        click("Review again" if i == 0 else "I recalled it")
    click("Done")
    assert len(ui.profile()["drills"]) == 3 and not ui.profile()["log"]
    ui.close()
    print("Independent, book-linked recall passed.", flush=True)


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
    click("Transmittance and absorbance", False)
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
    expect(button("Start mock exam")).to_be_visible()
    expect(p.locator("#mock-form")).to_have_value("ASCP · Foundations")
    click("5 cases")
    click("Start 5 cases", False)
    expect(button("Next case")).to_be_disabled()
    expect(p.get_by_role("timer")).to_have_text(re.compile(r"07:(30|[12][0-9])"))
    click("Flag for review")
    p.keyboard.press("a")
    click("Next case")
    click("Save & exit")
    click("Library")
    expect(p.locator("input[type=file]")).to_have_count(0)
    click("Study")
    click("Resume practice")
    expect(p.get_by_text("Case 2 of 5")).to_be_visible()
    p.clock.fast_forward(451000)
    expect(p.locator(".results")).to_contain_text("4 unanswered")
    assert len(ui.profile()["log"]) == 3
    click("Done reviewing")
    click("ASCP MLS")
    click("AMT MLS")
    click("Save preferences")
    click("Exams")
    click("5 cases")
    click("Start 5 cases", False)
    expect(p.get_by_text("Case 1 of 5")).to_be_visible()
    assert len(ui.profile()["session"]["items"]) == 5
    expect(p.get_by_role("timer")).to_have_text(re.compile(r"(05:00|04:5[0-9])"))
    click("Save & exit")
    p.clock.fast_forward(301000)
    expect(p.get_by_role("heading", name="Progress", exact=True)).to_be_visible()
    assert ui.profile()["recent"][0]["expired"]
    ui.close()
    print(
        "Custom builder, calculator, timed review, mock selection and expiry passed.",
        flush=True,
    )


def mocks(browser, url):
    for target, duration in [("ASCP", 18), ("AMT", 12)]:
        ui = Session(browser, url, clock=True)
        p = ui.page
        select = target + " · Foundations"
        ui.click("Exams")
        p.locator("#mock-form").select_option(label=select)
        expect(p.locator(".mock-summary")).to_contain_text(
            f"12 questions · {duration} min"
        )
        expect(p.locator(".mock-subjects li")).to_have_count(4)
        ui.screen("exam-" + target)
        ui.sizes("mock-" + target)
        ui.click("Start mock exam")
        before = ui.profile()["session"]
        assert before["mode"] == "Exam" and before["target"] == target
        assert before["deadline"] - before["started"] == duration * 60000
        assert len(set(q["id"] for q in before["items"])) == 12
        expect(p.locator(".feedback")).to_have_count(0)
        expect(ui.button("Calculator")).to_have_count(int(target == "ASCP"))
        ui.click("Flag for review")
        for i, row in enumerate(before["items"]):
            if i == 1:
                ui.click("Save & exit")
                p.reload(wait_until="networkidle")
                ui.click("Exams")
                expect(p.locator("#mock-form")).to_have_value(select)
                ui.click("Resume mock exam")
                assert ui.profile()["session"]["deadline"] == before["deadline"]
                assert ui.profile()["session"]["items"][1:] == before["items"][1:]
            expect(p.locator(".choice")).to_have_count(4)
            assert not p.locator(".feedback,.why,.result,.study-figures").count()
            assert not ui.profile()["log"]
            p.locator(".choice").nth(row["order"].index(0 if i else 1)).click()
            ui.click("Next case" if i < 11 else "Review answers")
        ui.click("1 flagged")
        ui.click("Case 1, flagged")
        p.locator(".choice").nth(before["items"][0]["order"].index(0)).click()
        ui.click("Review answers")
        assert not ui.profile()["log"]
        ui.click("Submit session")
        expect(p.locator(".results h1")).to_have_text("12 / 12 correct")
        expect(p.locator(".result")).to_have_count(12)
        ui.screen("score-" + target)
        for row in p.locator(".result").all():
            row.locator("summary").first.click()
            expect(row.locator(".why")).to_have_count(4)
            expect(row.locator(".feedback")).to_contain_text("PDF p")
            row.locator("summary").first.click()
        assert len(ui.profile()["log"]) == 12
        ui.click("Done reviewing")
        ui.click("Progress")
        expect(p.locator(".numbers h2").first).to_have_text("0 / 27")
        ui.click("Review & notes")
        ui.click("Upcoming", False)
        expect(p.locator(".record")).to_have_count(0)
        ui.click("Exams")
        p.locator("#mock-form").select_option(label=select)
        ui.click("Last result", False)
        expect(p.locator(".results h1")).to_have_text("12 / 12 correct")
        ui.click("Done reviewing")
        ui.click("Exams")
        p.locator("#mock-form").select_option(label=select)
        ui.click("Retake mock exam")
        ui.click("Save & exit")
        ui.click("Progress")
        expect(p.locator(".sub")).to_contain_text(
            "Review available after the current exam"
        )
        p.clock.fast_forward(duration * 60000 + 1000)
        expect(p.get_by_role("heading", name="Progress", exact=True)).to_be_visible()
        assert ui.profile()["recent"][0]["expired"]
        assert len(ui.profile()["log"]) == 12
        ui.close()
    print(
        "Both public mock forms passed launch, flags, resume, shuffle, results, retake and expiry.",
        flush=True,
    )
