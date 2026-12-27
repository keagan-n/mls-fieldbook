"""Create the reader's lesson index from the same validated content as the app."""

from collections import Counter

from tools.content import ROOT, compile_content

DESTINATION = ROOT / "docs/lessons.md"


def markdown(value):
    return value.replace("|", r"\|").replace("\n", " ")


def render(bundle):
    lessons = bundle["lessons"]
    areas = bundle["areas"]
    titles = {l["id"]: markdown(l["title"]) for l in lessons}
    counts = Counter(q["lessonId"] for q in bundle["cases"] if q["pool"] == "study")
    counts.update(q["lessonId"] for q in bundle["mockCases"])
    areas = [a for a in areas if any(l["area"] == a for l in lessons)]
    links = " · ".join(f"[{area}](#{area.lower().replace(' ', '-')})" for area in areas)
    rows = [
        "# Lesson index",
        "",
        f"The public app includes {len(lessons)} lessons and {sum(counts.values()):,} regular practice cases. "
        "Each lesson and practice question includes textbook page references.",
        "",
        "In **Library → Lessons**, search for a title or keyword. "
        "Use **Study → Add lessons** to queue the chapters you want to read. "
        "Choose **Study → Choose topics** to limit your practice questions as well.",
        "",
        links,
        "",
    ]
    for area in areas:
        group = [lesson for lesson in lessons if lesson["area"] == area]
        cases = sum(counts[lesson["id"]] for lesson in group)
        rows.extend(
            [
                f"## {area}",
                "",
                f"{len(group)} {'lesson' if len(group) == 1 else 'lessons'} · {cases} practice cases",
                "",
                "| Lesson | What you’ll learn | Cases |",
                "| --- | --- | ---: |",
            ]
        )
        for lesson in group:
            title = titles[lesson["id"]]
            objective = markdown(lesson["objective"])
            if "buildsOn" in lesson:
                objective += f" *Builds on {titles[lesson['buildsOn']]}.*"
            rows.append(f"| {title} | {objective} | {counts[lesson['id']]} |")
        rows.extend(["", "[Back to the index](#lesson-index)", ""])
    optional = bundle["libraryLessons"]
    practice = [l for l in optional if not l.get("readingOnly")]
    reading = len(optional) - len(practice)
    linked = sum(len(l["requires"]) for l in practice)
    rows.extend(
        [
            "## Lessons with a matching library",
            "",
            "The included lessons above remain readable. Their public cases and recall prompts "
            "are hidden when a study library is selected. "
            f"The app adds up to {len(optional)} lessons to the same screens after an update or import. "
            f"{len(practice)} lessons use {linked} distinct local practice questions. The other {reading} "
            "use verified illustrations for self-study. Each library lesson has textbook "
            "page references, a worked example, a walkthrough and a recall prompt. "
            "The case counts cover linked practice only. Other eligible questions remain grouped by book and subject.",
            "",
        ]
    )
    for area in bundle["areas"]:
        rows.extend(
            [
                f"### {area} with the library",
                "",
                "| Topic | Lesson | What you’ll learn | Linked cases |",
                "| --- | --- | --- | ---: |",
            ]
        )
        for lesson in optional:
            if lesson["area"] != area:
                continue
            count = (
                str(len(lesson["requires"]))
                if not lesson.get("readingOnly")
                else "Reading only"
            )
            rows.append(
                f"| {markdown(lesson['group'])} | {markdown(lesson['title'])} | {markdown(lesson['objective'])} | {count} |"
            )
        rows.extend(["", "[Back to the index](#lesson-index)", ""])
    rows.extend(["[Open the illustrated tour](../README.md#desktop-tour)", ""])
    return "\n".join(rows)


if __name__ == "__main__":
    DESTINATION.write_text(render(compile_content()), encoding="utf-8")
