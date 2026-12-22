"""Validate authored content, map cases to lessons and assemble disjoint exams.

Only explicit content directories feed the UI. No network or third-party
dependencies are used here. Structural checks cannot establish clinical truth.
"""

import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
AREAS = (
    "Chemistry",
    "Hematology",
    "Blood banking",
    "Microbiology",
    "Urinalysis",
    "Immunology",
    "Lab operations",
)
EXPECTED = dict(zip(AREAS, [60, 60, 60, 60, 20, 20, 20]))
LEVELS = ("Foundation", "Application", "Challenge")
GUIDE = [
    [
        "ASCP exam rules",
        "https://www.ascp.org/boc/earn-a-credential/examination-process/about-the-examination",
    ],
    [
        "MLS content guideline",
        "https://www.ascp.org/boc/docs/default-source/explore-credentials/content-guidelines/ascp_ascpi_mls_content_guideline.pdf",
    ],
]
AMT_GUIDE = [
    ["AMT exam rules", "https://americanmedtech.org/taking-your-exam/"],
    [
        "AMT MLS competencies",
        "https://www.americanmedtech.org/wp-content/uploads/2026/08/MLS-Content.pdf",
    ],
]
# First and last ID, app subject and the distinct AMT work area.
AMT_AREAS = (
    ("AL", 1, 44, "Lab operations", "General laboratory"),
    ("AC", 1, 38, "Chemistry", "Chemistry"),
    ("AH", 1, 32, "Hematology", "Hematology"),
    ("AH", 33, 42, "Hematology", "Coagulation and hemostasis"),
    ("AI", 1, 7, "Immunology", "Immunology and serology"),
    ("AB", 1, 22, "Blood banking", "Immunohematology"),
    ("AB", 23, 38, "Blood banking", "Blood banking and transfusion services"),
    ("AM", 1, 26, "Microbiology", "Microbiology"),
    ("AU", 1, 15, "Urinalysis", "Urinalysis and body fluids"),
)
PRIVATE = re.compile(
    r"drive\.google\.com|docs\.google\.com|/Users/|file://|@gmail\.com|localhost", re.I
)


def require(ok, label):
    if not ok:
        raise ValueError(label)


def load(directory: str) -> list[dict]:
    result = []
    for path in sorted((ROOT / "content" / directory).glob("*.json")):
        raw = path.read_text(encoding="utf8")
        require(not PRIVATE.search(raw), f"Private reference in {path.name}")
        items = json.loads(raw)
        require(isinstance(items, list) and items, f"Empty module: {path}")
        result.extend(items)
    return result


def string(s: object) -> bool:
    return isinstance(s, str) and bool(s.strip())


def text_fields(obj, fields):
    require(
        all(string(obj.get(f)) for f in fields),
        f"Missing text in {obj.get('id', fields)}",
    )


def validate_table(rows, label):
    require(isinstance(rows, list) and len(rows) >= 2, f"{label} table needs data")
    width = len(rows[0])
    require(
        2 <= width <= 12
        and all(
            isinstance(row, list) and len(row) == width and all(map(string, row))
            for row in rows
        ),
        f"{label} invalid table",
    )


def validate_common(obj: dict) -> None:
    text_fields(obj, ["id", "area"])
    label = obj["id"]
    require(obj["area"] in AREAS, f"{label} unknown area")
    refs = obj.get("sources")
    require(isinstance(refs, list) and refs, f"{label} missing references")
    for title, url in refs:
        link = urlsplit(url)
        require(
            string(title)
            and link.scheme == "https"
            and link.hostname
            and not link.username
            and not link.password
            and not link.port
            and not re.search(r'[\s<>\\"]', url)
            and not PRIVATE.search(url),
            f"{label} invalid source {url}",
        )


def index_lessons(chapters: list[dict]) -> tuple[dict[str, str], dict[str, dict]]:
    owner, index = {}, {}
    for lesson in chapters:
        validate_common(lesson)
        key = lesson["id"]
        require(
            re.fullmatch("[a-z]+(-[a-z0-9]+)+", key) and key not in index,
            f"Duplicate or invalid lesson {key}",
        )
        text_fields(lesson, ["title", "objective"])
        require(
            isinstance(lesson.get("sections"), list)
            and len(lesson["sections"]) >= 4
            and isinstance(lesson["cases"], list),
            f"Incomplete lesson {key}",
        )
        for section in lesson["sections"]:
            text_fields(section, ["title", "body"])
            if "table" in section:
                validate_table(section["table"], key)
        for exercise in ("example", "recall"):
            text_fields(lesson[exercise], ["prompt", "solution"])
        walkthrough = lesson.get("walkthrough")
        require(isinstance(walkthrough, dict), f"{key} invalid walkthrough")
        text_fields(walkthrough, ["prompt"])
        steps = walkthrough.get("steps")
        require(
            isinstance(steps, list)
            and len(steps) >= 3
            and all(map(string, steps))
            and len({s.strip() for s in steps}) == len(steps)
            and len(
                {
                    lesson[x]["prompt"].strip()
                    for x in ("example", "walkthrough", "recall")
                }
            )
            == 3,
            f"{key} needs a second, distinct case with worked reasoning",
        )
        index[key] = lesson
        for qid in lesson["cases"]:
            require(qid not in owner, f"{qid} mapped more than once")
            owner[qid] = key
    for key, lesson in index.items():
        if "buildsOn" in lesson:
            parent = lesson["buildsOn"]
            require(
                string(parent)
                and parent in index
                and "buildsOn" not in index[parent]
                and index[parent]["area"] == lesson["area"],
                f"{key} must build on a core lesson in the same subject",
            )
    return owner, index


def form_group(item):
    """A more specific review link must not reshuffle a saved exam."""
    return item.get("formGroup", item["lessonId"])


def assemble_forms(items: list[dict]) -> list[list[str]]:
    """Keep a constant task mix while spreading related cases and tables.

    Each full form has 30 direct, 40 applied and 30 more complex items.
    This is an editorial choice. Only subject ranges come from ASCP.
    """
    counts = Counter(q["area"] for q in items)
    require(counts == EXPECTED, f"Unexpected exam pool: {counts}")
    forms = [[], [], []]
    topics = [Counter() for _ in forms]
    tables = [0, 0, 0]
    for i, area in enumerate(AREAS):
        for level, count in zip(LEVELS, (3, 4, 3)):
            group = [q for q in items if q["area"] == area and q["level"] == level]
            require(
                len(group) == EXPECTED[area] * count // 10,
                f"Unexpected {area} {level} count: {len(group)}",
            )
            # The extra application items rotate across smaller subjects.
            quota = Counter((i + n) % 3 for n in range(len(group)))
            freq = Counter(form_group(q) for q in group)
            group.sort(
                key=lambda q: (
                    "table" not in q,
                    -freq[form_group(q)],
                    form_group(q),
                    q["id"],
                )
            )
            for q in group:
                key = form_group(q)
                j = min(
                    (k for k in quota if quota[k]),
                    key=lambda k: (
                        topics[k][key],
                        tables[k] if "table" in q else 0,
                        -quota[k],
                    ),
                )
                quota[j] -= 1
                forms[j].append(q["id"])
                topics[j][key] += 1
                tables[j] += int("table" in q)
    require(all(len(f) == 100 for f in forms), "Unbalanced forms")
    return forms


def assemble(exam, practice, chapters, checkpoints=(), amt=()):
    links, index = index_lessons(chapters)
    ids, stems, output = set(), set(), []
    require(set(links) == {q["id"] for q in exam}, "Case links differ from exam pool")
    amt_codes = {
        f"{prefix}{i:03d}": (area, label)
        for prefix, start, end, area, label in AMT_AREAS
        for i in range(start, end + 1)
    }
    for pool, items in [
        ("exam", exam),
        ("study", practice),
        ("checkpoint", checkpoints),
        ("amt", amt),
    ]:
        for q in items:
            validate_common(q)
            text_fields(q, ["topic", "stem"])
            qid = q["id"]
            lesson = q.get("lessonId")
            require(
                "formGroup" not in q, f"{qid} form group is assigned by the compiler"
            )
            if pool == "exam":
                group = links[qid]
                require(index[group]["area"] == q["area"], f"{qid} exam area mismatch")
                lesson = q.get("lessonId", group)
                if lesson != group:
                    q = dict(q, formGroup=group)
            require(
                string(lesson)
                and lesson in index
                and index[lesson]["area"] == q["area"],
                f"{qid} lesson mismatch {lesson}",
            )
            if "table" in q:
                validate_table(q["table"], qid)
            stem = " ".join(q["stem"].casefold().split())
            require(qid not in ids and stem not in stems, f"Duplicate {qid}")
            require(
                re.fullmatch(r"[A-Z]{1,3}[0-9]{2,4}", qid), f"Invalid case ID {qid}"
            )
            ids.add(qid)
            stems.add(stem)
            for key in ("options", "why"):
                values = q.get(key)
                require(
                    isinstance(values, list)
                    and len(values) == 4
                    and all(map(string, values))
                    and len({v.strip() for v in values}) == 4,
                    f"{qid} invalid {key}",
                )
            level = q.get("level", "Application")
            require(level in LEVELS, f"Invalid level {qid}")
            if pool == "amt":
                require(
                    qid in amt_codes and amt_codes[qid][0] == q["area"],
                    f"AMT area mismatch {qid}",
                )
                q = dict(q, amtArea=amt_codes[qid][1])
            output.append(dict(q, lessonId=lesson, pool=pool, level=level))
    forms = assemble_forms(output[: len(exam)])
    require({q["id"] for q in amt} == set(amt_codes), "AMT form missing required cases")
    amt_areas = [
        dict(name=name, area=area, count=end - start + 1)
        for _, start, end, area, name in AMT_AREAS
    ]
    return dict(
        areas=AREAS,
        cases=output,
        lessons=chapters,
        forms=forms,
        guide=GUIDE,
        amtGuide=AMT_GUIDE,
        amtAreas=amt_areas,
        amtForm=list(amt_codes),
    )


def compile_content() -> dict:
    return assemble(
        load("questions"),
        load("practice"),
        sorted(load("lessons"), key=lambda l: not l.get("cases")),
        load("checkpoints"),
        load("amt"),
    )


if __name__ == "__main__":
    bundle = compile_content()
    (ROOT / "app/generated.json").write_text(
        json.dumps(bundle, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
    )
    print(
        f"{len(bundle['cases'])} cases · {len(bundle['lessons'])} lessons · "
        f"{len(bundle['forms'])} ASCP forms · 1 AMT form"
    )
