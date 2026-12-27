"""Validate authored content, map cases to lessons and assemble disjoint exams.

Only explicit content directories feed the UI. No network or third-party
dependencies are used here. Structural checks cannot establish clinical truth.
"""

import hashlib
import json
import re
from collections import Counter
from pathlib import Path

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
GUIDE, AMT_GUIDE = [], []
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
    for ref in refs:
        require(
            string(ref)
            and not PRIVATE.search(ref)
            and not re.search(r"(?i)https?:|www\.|[<>]", ref)
            and re.search(r" · PDF pp?\. [1-9][0-9]*(?:[–, -]+[1-9][0-9]*)*$", ref),
            f"{label} needs a book, edition and PDF page",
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


# The locks cover independent review decisions. A reference field or an import's
# self-declared review status never grants permission to publish a lesson.
FIGURE_LOCK = "12dfde80afd060f0111a900a199597591783487544e94f55cda9a4454ef1602f"
HISTORY_LOCK = "37d880165744aea58b426a1d82ae04351caa21640be7ab5391abda4ffd858baf"
REGION_LOCK = "c75fe1e665774e6766bc7b2901aaf7d413fcb0d407eef9cf0172ed28eae06888"
LESSON_LOCK = "3a9118781f025c9060bbd5f079bb03068099e9f4cc729a6626f5cb0a7cdf29c4"
STUDY_TOPIC_LOCK = "b9668db7b37b96126130b3c10e97cf7424a6242f307e3a040e1e2809b247fe55"
MATCH_LOCK = "0bde58cbafd9686f0a1b2a93ae1be8698c92bf0c453c27aed0293f91aa29e02a"
BOOK_LOCK = "cc8b0fd71e88e6e1d8ac764a5e3d5d6241e704d42ca13cad066587a4a3f41834"


def digest(value):
    raw = json.dumps(value, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode()).hexdigest()


def validate_study_topics(topics, eligible, reserved):
    """One primary ASCP practice topic per match, independent of reading links."""
    assigned = set()
    identifiers = set(reserved)
    for topic in topics:
        require(
            set(topic) == {"id", "area", "title", "group", "requires"}
            and topic["area"] in {"Chemistry", "Blood banking", "Hematology"}
            and re.fullmatch(r"ascp-[a-z0-9-]+", topic["id"])
            and topic["id"] not in identifiers
            and all(string(topic[k]) for k in ("group", "title"))
            and not re.search(
                r"LX[0-9a-f]{20}|https?://|www\.", json.dumps(topic), re.I
            )
            and isinstance(topic["requires"], list)
            and topic["requires"],
            "Invalid study topic",
        )
        identifiers.add(topic["id"])
        for key in topic["requires"]:
            require(
                key in eligible and key not in assigned,
                "Missing or conflicting question assignment",
            )
            assigned.add(key)


def validate_extensions(chapters, matches, regions, reserved):
    """Only reviewed references can connect the shipped notes to a local bank."""
    require(isinstance(chapters, list) and chapters, "Missing library lessons")
    _, index = index_lessons([dict(l, cases=[]) for l in chapters])
    require(not set(index).intersection(reserved), "Reused lesson ID")
    used = set()
    for chapter in chapters:
        key = chapter["id"]
        require(key.startswith("volume-"), f"Unrecognized library lesson {key}")
        require(
            set(chapter)
            <= {
                "id",
                "area",
                "title",
                "objective",
                "sections",
                "example",
                "walkthrough",
                "recall",
                "sources",
                "group",
                "requires",
                "readingOnly",
                "checks",
            },
            f"Unexpected library data in {key}",
        )
        text_fields(chapter, ["group"])
        checks = chapter.get("checks", [])
        if checks:
            require(
                len(checks) == 2
                and len(
                    {
                        x["prompt"]
                        for x in checks
                        + [
                            chapter["recall"],
                            chapter["example"],
                            chapter["walkthrough"],
                        ]
                    }
                )
                == 5,
                "Duplicate practice prompt",
            )
            for x in checks:
                require(set(x) == {"prompt", "solution"}, "Invalid teaching exercise")
                text_fields(x, ["prompt", "solution"])
        needs = chapter["requires"]
        require(isinstance(needs, list), f"Missing evidence for {key}")
        if chapter.get("readingOnly") is True:
            require(
                not needs and any(r.get("lessonId") == key for r in regions),
                f"Missing book illustration for {key}",
            )
        else:
            require(len(needs) >= 3, f"Insufficient practice for {key}")
        for item in needs:
            require(
                isinstance(item, str) and item in matches and item not in used,
                f"Unapproved or repeated practice in {key}",
            )
            used.add(item)
    require(
        not re.search(r"LX[0-9a-f]{20}", json.dumps(chapters)),
        "Private ID in library lessons",
    )


MOCK_LOCK = "c3fb46d999dd393b57c15baafd72a794692cefc14a47ff13156e24ab2de41822"


def compile_mocks(bundle, lessons, ids, stems, practice):
    """Build dedicated short forms and private requirements. Never refill from practice."""
    require(set(bundle) == {"ascp", "amt", "library"}, "Unexpected mock collection")
    require(
        not re.search(r"LX[0-9a-f]{20}", json.dumps(bundle), re.I), "Private mock ID"
    )
    records = []
    groups = []
    for target, pool, prefix in [("ascp", "exam", "SPK"), ("amt", "amt", "MTK")]:
        group = []
        require(len(bundle[target]) == 12, "Incomplete public mock")
        for entry in bundle[target]:
            require(
                set(entry)
                == {"id", "topic", "lessonId", "stem", "options", "why", "sources"},
                "Unexpected mock field",
            )
            l = lessons.get(entry["lessonId"])
            require(l is not None, "Mock has no reviewed source lesson")
            q = dict(entry, area=l["area"], pool=pool, level="Application")
            validate_common(q)
            text_fields(q, ["stem", "topic"])
            require(
                q["id"] not in ids and re.fullmatch(prefix + r"[0-9]{3}", q["id"]),
                "Duplicate or invalid mock ID",
            )
            stem = " ".join(q["stem"].casefold().split())
            require(stem not in stems, "Repeated practice or mock prompt")
            for name in ("options", "why"):
                values = q[name]
                require(
                    isinstance(values, list)
                    and len(values) == 4
                    and all(map(string, values))
                    and len({" ".join(v.casefold().split()) for v in values}) == 4,
                    "Incomplete mock answers",
                )
            ids.add(q["id"])
            stems.add(stem)
            records.append(q)
            group.append(q["id"])
        groups.append(group)
    seen = set(practice)
    titles = set()
    library = bundle["library"]
    require(
        [f["target"] for f in library] == ["ASCP"] * 3 + ["AMT"],
        "Missing reserved mocks",
    )
    for f in library:
        require(
            set(f) == {"target", "title", "entries"}
            and string(f["title"])
            and f["title"].startswith(f["target"] + " · ")
            and f["title"] not in titles,
            "Invalid reserved form",
        )
        titles.add(f["title"])
        require(
            len(f["entries"]) == (13 if f["target"] == "ASCP" else 15),
            "Incomplete library mock",
        )
        for row in f["entries"]:
            require(
                set(row) == {"digest", "area", "book", "page", "keyPage"}
                and row["area"] in AREAS
                and row["book"] in {1, 16, 19, 22, 27, 34}
                and all(
                    type(row[k]) is int and row[k] > 0
                    for k in ("book", "page", "keyPage")
                ),
                "Invalid mock evidence",
            )
            key = row["digest"]
            require(
                isinstance(key, str)
                and re.fullmatch("[0-9a-f]{64}", key)
                and key not in seen,
                "Repeated or malformed mock match",
            )
            seen.add(key)
    return records, groups, library


def compile_content() -> dict:
    base = ROOT / "content"
    history = json.loads((base / "history.json").read_text(encoding="utf8"))
    source = json.loads((base / "textbooks.json").read_text(encoding="utf8"))
    require(digest(source) == BOOK_LOCK, "Textbook evidence needs review")
    require(digest(history) == HISTORY_LOCK, "Unexpected history index")
    regions = json.loads((ROOT / "desktop/studyLinks.json").read_text(encoding="utf8"))
    require(digest(regions) == REGION_LOCK, "Changed lesson figures need review")
    matches = json.loads(
        (ROOT / "app/core/studyMatches.json").read_text(encoding="utf8")
    )
    require(
        digest(matches) == MATCH_LOCK, "Changed private study eligibility needs review"
    )
    notes = json.loads((ROOT / "app/core/figureReview.json").read_text(encoding="utf8"))
    require(digest(notes) == FIGURE_LOCK, "Changed picture review needs approval")
    require(
        set(notes) == {d for d, r in matches.items() if len(r) > 3},
        "Missing or unmatched picture review",
    )
    variants = [n["revision"] for n in notes.values() if "revision" in n]
    require(
        len(variants) == len(set(variants))
        and all(
            re.fullmatch(r"[a-f0-9]{64}", v) and v not in matches for v in variants
        ),
        "Invalid restored prompt",
    )
    for d, note in notes.items():
        require(
            len(matches[d]) == 4
            and set(note) <= {"label", "pointers", "erratum", "explanation", "revision"}
            and string(note.get("label")),
            "Invalid image reference",
        )
        require(
            not re.search(r"LX[0-9a-f]{20}|https?://|www\\.", json.dumps(note), re.I),
            "Private picture data",
        )
        for pt in note.get("pointers", []):
            require(
                len(pt) == 2
                and all(isinstance(v, (float, int)) and 0 <= v <= 1 for v in pt),
                "Bad arrow position",
            )
    chapters = [dict(l, cases=[]) for l in source["lessons"]]
    _, index = index_lessons(chapters)
    ids = {r["id"] for k in ("topics", "cases") for r in history[k]}
    require(not ids.intersection(index), "Do not reuse a retired lesson ID")
    output, stems = [], set()
    for item in source["cases"]:
        qid = item["id"]
        parent = index[item["lessonId"]]
        q = dict(item, pool="study", area=parent["area"], level="Application")
        validate_common(q)
        text_fields(q, ["topic", "stem"])
        require(re.fullmatch(r"TX[0-9]{3}", qid) and qid not in ids, "Case ID conflict")
        stem = " ".join(q["stem"].casefold().split())
        require(stem not in stems, "Duplicate question")
        stems.add(stem)
        ids.add(qid)
        for key in ("options", "why"):
            values = q[key]
            require(
                isinstance(values, list)
                and len(values) == 4
                and all(map(string, values))
                and len({v.strip() for v in values}) == 4,
                f"{qid} invalid {key}",
            )
        parent["cases"].append(qid)
        output.append(q)
    require(set(index) == {q["lessonId"] for q in output}, "Missing practice")
    extensions = json.loads((base / "library-lessons.json").read_text(encoding="utf8"))
    require(digest(extensions) == LESSON_LOCK, "Library lesson evidence needs review")
    validate_extensions(extensions, matches, regions, ids.union(index))
    mocks = json.loads((base / "mock-exams.json").read_text(encoding="utf8"))
    require(digest(mocks) == MOCK_LOCK, "Mock questions or assignments need review")
    parents = {l["id"]: l for l in [*chapters, *extensions]}
    mock_cases, groups, library_exams = compile_mocks(
        mocks, parents, ids.union(parents), stems, matches
    )
    topics = json.loads((ROOT / "app/core/studyTopics.json").read_text(encoding="utf8"))
    require(digest(topics) == STUDY_TOPIC_LOCK, "Topic assignments need review")
    legacy = {q["digest"] for form in library_exams for q in form["entries"]}
    validate_study_topics(topics, legacy.union(matches), ids.union(parents))
    return dict(
        areas=AREAS,
        cases=output,
        lessons=chapters,
        libraryLessons=extensions,
        mockCases=mock_cases,
        libraryExams=library_exams,
        forms=[groups[0]],
        amtForm=groups[1],
        guide=[],
        amtGuide=[],
        amtAreas=[],
        history=history,
    )


def study_bundle(catalog: dict) -> dict:
    require(catalog == compile_content(), "Only the reviewed catalog may ship")
    raw = json.dumps(catalog)
    require(
        not re.search(r"https?://|www\.", raw, re.I) and not PRIVATE.search(raw),
        "Online or private study reference",
    )
    return catalog


if __name__ == "__main__":
    bundle = study_bundle(compile_content())
    (ROOT / "app/generated.json").write_text(
        json.dumps(bundle, ensure_ascii=False, separators=(",", ":")), encoding="utf8"
    )
    print(
        f"{len(bundle['cases'])} public cases · {len(bundle['lessons'])} public lessons · "
        f"{len(bundle['libraryLessons'])} conditional library lessons · "
        f"{len(bundle['mockCases'])} migrated study cases"
    )
