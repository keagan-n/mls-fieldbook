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
    links = " · ".join(f"[{area}](#{area.lower().replace(' ', '-')})" for area in areas)
    rows = [
        "# Lesson index",
        "",
        f"Browse all {len(lessons)} lessons and {sum(counts.values()):,} regular practice cases. "
        "The counts exclude delayed checks and full practice exams.",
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
                f"{len(group)} lessons · {cases} practice cases",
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
    rows.extend(["[Open the illustrated tour](../README.md#desktop-tour)", ""])
    return "\n".join(rows)


if __name__ == "__main__":
    DESTINATION.write_text(render(compile_content()), encoding="utf-8")
