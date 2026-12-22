import re

from playwright.sync_api import expect

from .session import LESSONS, Session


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
