"""Assemble authorized, local-only material. Never output to the repository."""

import argparse
import collections
import csv
import hashlib
import io
import json
import math
import os
import re
from pathlib import Path

import pypdfium2 as pdfium

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "app/features/books"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument(
    "work", type=Path, help="Private directory with verified local extraction files"
)
parser.add_argument(
    "inventory", type=Path, help="Private title index in Drive listing order"
)
args = parser.parse_args()
work = args.work.resolve()
out = work / "private-pack"
if work == ROOT or ROOT in work.parents or out.is_symlink():
    raise SystemExit("Choose a private location outside the checkout.")
os.umask(0o077)


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def private(name, default):
    p = work / (name + ".json")
    return read(p) if p.exists() else default


inventory = read(args.inventory)


# Coordinate maps apply to one exact layout of each source.
LAYOUTS = {
    1: "b9bfc33887d48005018ffeac063078a65933be610b828a927e0a1333de8e2e31",
    5: "b18b1c3b23fcabbb400513fa49c23f1bbe1971d6bcf3f7be5a256c60db93d180",
    7: "5c15b6ae4978f177e45929d1cbf2a54f4971073ccd99136549af3be368c2da94",
    8: "a14ceb122a71c6dbc4af7538360dc426b7031b047f21aca3f39a01fbb0eb5b37",
    10: "879b7c922628fb4ee0ac4118be38a6cd594e5b925e7e8a87b7871f73c913a595",
    17: "129aee8cd0472eb2d9435202dd9e59c9f4f8f36ee0328df3497320f39d58f3be",
    30: "5ca790752bfffece4d833895b52b26f107e659004f7e2174d6d369a817e84ac7",
}


def book(i):
    source = Path(inventory[i]["path"])
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    if digest != LAYOUTS.get(i):
        raise ValueError(
            f"Unverified layout for source {i}. Review the edition and coordinates."
        )
    doc = pdfium.PdfDocument(source)
    doc.cache_id = digest
    return doc


bank = read(ROOT / "app/generated.json")
if "history" in bank:
    raise SystemExit(
        "Automatic keyword mapping to retired lessons is disabled. "
        "Use an independently reviewed source ledger."
    )
out.mkdir(exist_ok=True)
lessons = {l["id"]: l for l in bank["lessons"]}
sources = {q["id"]: q for q in bank["cases"]}
links = read(REF / "readingPages.json")


def words(s):
    return set(re.findall(r"[a-zA-Z0-9α-ω]{3,}", s.lower())) - set(
        "has the are blood which with present patient into for and from using this after history result most these that what following not how level values findings likely results test tests laboratory was than type best used when between more during would should disease each under normal cases measured sample elevated".split()
    )


# Assign only a reading topic within the predetermined subject. Never infer a key.
anchors = {}
for k, v in links.items():
    if "boc" in v:
        anchors[v["boc"]["chapter"], v["boc"]["item"]] = (
            k if k in lessons else sources[k]["lessonId"]
        )
weights = {}
df = collections.Counter()
for id_, l in lessons.items():
    head = words(l["title"] + " " + l["objective"])
    terms = words(" ".join(x["title"] + " " + x["body"] for x in l["sections"]))
    other = words(
        " ".join(
            q["stem"] + " " + q["topic"]
            for q in bank["cases"]
            if q["lessonId"] == id_ and q["pool"] == "study"
        )
    )
    weights[id_] = {
        w: 5 if w in head else 2 if w in other else 1 for w in terms | head | other
    }
    df.update(weights[id_].keys())


def match(area, body, anchor):
    vocab = words(body)

    def score(id_):
        return sum(
            weights[id_][w] * math.log(141 / (1 + df[w]))
            for w in sorted(vocab & weights[id_].keys())
        )

    chosen = max(
        (k for k, l in lessons.items() if l["area"] == area), key=score, default=None
    )
    if anchor in lessons and lessons[anchor]["area"] == area:
        return anchor, "anchor"
    if chosen and score(chosen) >= 6:
        return chosen, "lexical"
    return None, "hold"


def extract(doc, box):
    p = doc[box["page"] - 1]
    t = p.get_textpage()
    h = p.get_height()
    s = t.get_text_bounded(
        left=box["x"],
        top=h - box["y"],
        right=box["x"] + box["width"],
        bottom=h - box["y"] - box["height"],
    )
    t.close()
    p.close()
    return s.strip()


def tidy(s):
    s = s.replace("\u00ad", "").replace("ﬁ", "fi").replace("ﬂ", "fl").replace("ﬀ", "ff")
    s = re.sub(r'["!]e\b', "The", s)
    s = re.sub(
        r'["!](?=alassem|rombo|ere|ese|at\b|is\b|yro|ick|in\b|ird|iamine|ymus|rough)',
        "Th",
        s,
    )
    s = re.sub(r"(\d)(mg|mmol|µg|µmol|ng|g|pg|mEq)/", r"\1 \2/", s)
    s = re.sub(r"[ \t]*\r?\n\s*", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def illustration(doc, r, label):
    key = hashlib.sha256(
        json.dumps([doc.cache_id, r], sort_keys=True).encode()
    ).hexdigest()[:32]
    if (out / (key + ".webp")).is_file():
        return {"id": key, "label": label}
    p = doc[r["page"] - 1]
    width, height = p.get_size()
    crop = (r["x"], height - r["y"] - r["height"], width - r["x"] - r["width"], r["y"])
    if min(crop) < -0.1:
        raise ValueError("Figure extends outside its page")
    bitmap = p.render(
        scale=min(5, 1600 / r["width"], 1600 / r["height"]),
        crop=tuple(max(0, v) for v in crop),
        draw_annots=False,
    )
    data = io.BytesIO()
    bitmap.to_pil().convert("RGB").save(data, format="WEBP", lossless=True, method=3)
    bitmap.close()
    p.close()
    raw = data.getvalue()

    (out / (key + ".webp")).write_bytes(raw)
    return {"id": key, "label": label}


def keytext(s, n, key):
    header = re.search(
        r"(?:^|\n)\s*" + str(n) + r"[.,]\s*" + "abcd"[key] + r"\s+", s, re.I
    )
    if not header:
        return ""
    s = s[header.end() :]
    s = re.split(
        r"\s*[\[(](?:QCMLS|QCM|[A-Z][A-Za-z& .,\-]{1,50}\s*(?:19|20)\d{2})", s
    )[0]
    return tidy(re.sub(r"\s*\d+\s*$", "", s))


chem, heme, blood, micro, urine, immune, lab = bank["areas"]
boc_area = [None, blood, chem, urine, heme, heme, None, lab, immune]
harr_area = [None, heme, heme, immune, blood, chem, urine, None, None, lab]
success_area = {
    1: chem,
    2: heme,
    3: heme,
    4: immune,
    5: blood,
    11: urine,
    12: lab,
    13: lab,
    14: lab,
    15: lab,
    16: lab,
}
if not (work / "ocr-holds.json").is_file():
    raise ValueError("Supply the reviewed hold list before building any study pack")
holds = set(private("ocr-holds", []))
editorial = private("editorial", {})
boc_reviewed = private("boc-reviewed", {})
candidates = []
skips = collections.Counter()
seen = set()


def add(
    ref,
    area,
    stem,
    options,
    key,
    explanation,
    *,
    priority=2,
    images=None,
    anchor=None,
    review=None,
):
    options = [tidy(x) for x in options]
    stem = tidy(stem)
    if ref[0] == "BOC":
        stem = re.sub(r"([?:])\s+[^\s]{1,8}(?:\s+[^\s]{1,5})?$", r"\1", stem)
        if stem[-1:] not in ("?", ":", ".") or re.search(
            r"[{}|$~!\\#@]|\b(?:M[L1I][S5]|ONLY|AABB|JCAHO)\b|\b[A-Za-z]{4,}[A-Z][a-z]{2,}",
            stem + " " + " ".join(options),
        ):
            skips["typography"] += 1
            return
        if re.search(
            r"[\[\]{}!$|#~]|QCMLS|MLT|(?:chapter|table) [0-9]", explanation, re.I
        ):
            explanation = ""
    text = " ".join([stem, *options])
    norm = re.sub(r"\W", "", stem.lower())
    if area not in (chem, heme, blood, urine, lab, immune):
        skips["outside selected subjects"] += 1
        return
    if (
        len(options) != 4
        or key not in range(4)
        or not all(options)
        or len(set(x.lower() for x in options)) != 4
        or len(stem) < 12
        or len(text) > 1500
        or len(explanation) > 3000
        or re.search(r'[\x00-\x08\x0b-\x1f�\uE000-\uF8FF]|[!"][a-z]|[a-z]#[a-z]', text)
        or any(re.match(r"^[a-dA-D][.)]\s", v) for v in options)
    ):
        skips["layout or glyph"] += 1
        return
    if re.search(
        r"\b(all|none|any|both) (of the )?(above|following (are |is )?(correct|true)|[A-D] and [A-D])|(?:^|\s)[A-D] (?:and|or) [A-D]\b|previous (?:case|question)|question (?:number )?\d+|FDA|CLIA|AABB|donor deferral|donor eligibility|deferr?ed|OSHA|CDC|regulation|federal law|which of these statements|CLSI|select all|see page",
        text,
        re.I,
    ):
        skips["policy or dependent"] += 1
        return
    if not images and re.search(
        r"\b(?:figure|illustrat\w+|pictured|shown|photomicrograph|plate \d|diagram|see below|photograph|this image|panel below|this slide|table below)\b",
        stem,
        re.I,
    ):
        skips["visual dependency"] += 1
        return
    if re.search(
        r"\b(?:following data|following test results|preceding|previous specimen|patient described|regulations?|eligibility|deferral|expires?|expiration|donors?|guidelines?|guidance|shelf life|standard precautions)\b",
        stem,
        re.I,
    ):
        skips["sensitive or incomplete context"] += 1
        return
    if re.search(
        r"(?i)\b(?:all (?:of )?these|all (?:of )?the above|both a and b|see (?:chapter|page)|previous question|following data|previously described)\b",
        text,
    ):
        skips["dependent"] += 1
        return
    if norm in seen:
        skips["duplicate stem"] += 1
        return
    lesson, method = match(area, text, anchor)
    if not lesson:
        skips["no reliable topic"] += 1
        return
    seen.add(norm)
    correct = options.pop(key)
    opts = [correct] + options
    identifier = (
        "LX"
        + hashlib.sha256(
            json.dumps([ref, stem, opts], ensure_ascii=False).encode()
        ).hexdigest()[:20]
    )
    if identifier in holds:
        skips["manual hold"] += 1
        return
    # Bind transcription repairs to a specific captured item. Never infer or change its key.
    note = editorial.get(identifier, {})
    if note.get("lessonId"):
        target = note["lessonId"]
        if lessons[target]["area"] != area:
            raise ValueError("Editorial mapping changes the question subject")
        lesson, method = target, "reviewed"
    stem = note.get("stem", stem)
    why = "" if note.get("omitRationale") else tidy(explanation or "")
    for before, after in note.get("replace", {}).items():
        stem = stem.replace(before, after)
        opts = [v.replace(before, after) for v in opts]
        why = why.replace(before, after)
    if images:
        why = re.sub(r"Refer to Color Plate \d+\.\s*", "", why)
        why = re.sub(r"Color Plate \d+", "the image", why)
        why = re.sub(r"^the image", "The image", why)
    if re.search(r"(?i)\b(?:plate|see page|chapter)\s*\d+", why):
        why = ""
    if len(why) < 15 or re.search(
        r"[\x00-\x08\x0b-\x1f�]|[!\"#][a-z]|\b(?:answer|choice|option)\s+[a-d]\b|\b(?:Figure|Table|question)\s*\d+",
        why,
        re.I,
    ):
        why = (
            "Review the lesson on "
            + lessons[lesson]["title"]
            + " to revisit this topic."
        )

    def immunoglobulin(s):
        return re.sub(r"\blg(?=[AGMDE]\d?\b)", "Ig", s)

    stem = immunoglobulin(stem)
    opts = [immunoglobulin(x) for x in opts]
    why = immunoglobulin(why)
    if len(set(opts)) != 4:
        skips["duplicate options after correction"] += 1
        return
    q = dict(id=identifier, lessonId=lesson, stem=stem, options=opts, explanation=why)
    if images:
        q["images"] = images
    if review:
        q["reviewImages"] = review
    candidates.append((priority, ref, method, q))


def from_views():
    h = book(17)
    rationales = private("harr-mock-why", {})
    for v in private("harr-views", []):
        n = v["item"]
        if v["mock"]:
            if n >= 83 or n == 20:
                continue
            area = next(
                a
                for end, a in [
                    (17, chem),
                    (35, heme),
                    (50, immune),
                    (70, blood),
                    (82, urine),
                ]
                if n <= end
            )
            why = rationales.get(str(n), "")
        else:
            if n == 58 or n in range(9, 23) or n > 52:
                continue
            area = next(
                a
                for end, a in [
                    (1, immune),
                    (6, chem),
                    (8, heme),
                    (29, urine),
                    (50, heme),
                    (52, urine),
                ]
                if n <= end
            )
            why = keytext(extract(h, v["answer"]), n, v["key"])
        if not v.get("options"):
            continue
        stem = " ".join(extract(h, b) for b in v["prompt"])
        options = [" ".join(extract(h, b) for b in opt) for opt in v["options"]]
        images = [illustration(h, r, "Case figure") for r in v.get("images", [])]
        if images:
            stem = re.sub(r"\b[Pp]late\s+\d+[AB]?\b", "The image", stem)
            stem = (
                stem.replace("the The image", "the image")
                .replace("in The image", "in the image")
                .replace("on The image", "in the image")
            )
        add(
            ("Harr mock" if v["mock"] else "Harr plate", n),
            area,
            stem,
            options,
            v["key"],
            why,
            images=images,
            priority=0 if v["mock"] else 1,
        )
    h.close()
    b = book(1)
    chapters = read(REF / "bocPages.json")
    for v in private("boc-parsed", []):
        ch, n = v["chapter"], v["item"]
        area = boc_area[ch]
        if not area or not v.get("options"):
            skips["inseparable options"] += 1
            continue
        r = v["prompt"][0]
        # Omit suspect tables, long vignettes spanning items and low-confidence OCR.
        crop = boc_reviewed.get(f"{ch}/{n}")
        if len(v["prompt"]) != 1 or (not crop and r["height"] > 58):
            skips["complex prompt"] += 1
            continue
        stem = extract(b, r)
        images = []
        anchor = anchors.get((ch, n))
        if crop:
            page_no, x, y, width, height, anchor = crop
            if page_no != r["page"] or lessons[anchor]["area"] != area:
                raise ValueError("Review the original BOC item and figure together")
            stem = extract(b, {**r, "height": y - r["y"] - 1})
            stem = re.sub(r"^.*?(?=\b" + str(n) + r"[.,]\s)", "", stem, flags=re.S)
            stem = re.sub(r"(?i)\bM[L1I]S\s+ONLY.*", "", stem).strip()
            stem = re.sub(r"([:?]).*$", r"\1", stem, flags=re.S)
            if not stem.endswith(("?", ":")):
                stem += ":"
            stem = (
                stem.replace("normal 4 newborn", "normal newborn")
                .replace("photomicrographis", "photomicrograph is")
                .replace("Levy-Jennings", "Levey-Jennings")
            )
            box = dict(page=page_no, x=x, y=y, width=width, height=height)
            images = [illustration(b, box, "Case figure")]
        m = re.match(r"^\s*" + str(n) + r"[.,]\s*(.+)$", stem, re.S)
        if not m:
            skips["unconfirmed start"] += 1
            continue
        stem = m[1]
        options = [" ".join(extract(b, x) for x in opt) for opt in v["options"]]
        if crop:
            options = [v.replace("thrombastheniaww", "thrombasthenia") for v in options]
        if (
            any(len(x.splitlines()) > 3 for x in options)
            or re.search(
                r"\b(?:Acause|Apatient|Atechnologist|Anurse|Amedical|Ablood|Agroup|Aperson|Aman|Awoman)\b",
                stem,
            )
            or any(re.search(r"\d{1,3}\.\s*[A-Z][a-z]", x) for x in options)
        ):
            skips["uncertain option or OCR"] += 1
            continue
        c = chapters[ch - 1]
        offset = 0
        for page_index, count in enumerate(c["explanations"]):
            offset += count
            if offset >= n:
                page = c["firstPage"] + len(c["questions"]) + page_index
                break
        top = c["starts"][n - 1][1]
        end = c["starts"][n][1] if n < offset else 690
        why = keytext(
            extract(b, dict(page=page, x=42, y=top, width=526, height=end - top)),
            n,
            v["key"],
        )
        if not why:
            skips["unconfirmed explanation"] += 1
            continue
        add(
            ("BOC", ch, n),
            area,
            stem,
            options,
            v["key"],
            why,
            anchor=anchor,
            images=images,
            priority=1 if crop else 2,
        )
    b.close()


def other_items():
    plates = book(30)
    for file, title in [
        ("success-mock", "Success mock"),
        ("success-parsed", "Success"),
        ("harr-parsed", "Harr"),
    ]:
        for q in private(file, []):
            ch = int(q["chapter"])
            area = (
                harr_area[ch]
                if title == "Harr"
                else success_area.get(ch, q.get("area"))
            )
            if area == "Laboratory operations":
                area = lab
            if area == "Urinalysis and body fluids":
                area = urine
            if area not in (blood, chem, heme, urine, lab, immune):
                continue
            images = [
                illustration(plates, b, "Case figure") for b in q.get("images", [])
            ]
            text = q["stem"]
            if images:
                text = re.sub(
                    r"(?i)\b(?:color )?plate\s+\d+[AB]?\b", "the image", text
                ).replace("the the image", "the image")
            add(
                (title, ch, q["printed"], q["item"]),
                area,
                text,
                q["options"],
                q["key"],
                q.get("why", ""),
                priority=0 if ch == 17 else 2,
                images=images,
            )
    plates.close()


def add_figures():
    doc = book(8)
    figures = collections.defaultdict(list)
    targets = {
        "1-1": "heme-differential",
        "1-1H": "heme-platelets",
        "7-3": "heme-marrow",
        "7-5": "heme-marrow",
        "7-6": "heme-marrow",
        "7-8": "immune-function",
        "7-9": "immune-function",
        "7-10": "heme-nodal",
        "7-11": "immune-function",
        "7-13": "heme-marrow",
        "8": "heme-reticulocytes",
        "12": "heme-differential",
        "13": "heme-platelets",
        "14": "heme-enzymes",
        "16-1": "heme-platelets",
        "16": "heme-film",
        "17": "heme-marrow",
        "20": "heme-anemia",
        "21": "heme-anemia",
        "22": "heme-aplasia",
        "24": "heme-membrane",
        "25": "heme-hemolysis",
        "26": "blood-aiha",
        "27": "heme-globin",
        "28": "heme-film",
        "29": "heme-leukocytes",
        "32": "heme-acute",
        "33": "heme-mpn",
        "34": "heme-marrow",
        "35": "heme-acute",
        "36": "heme-nodal",
        "40": "heme-platelets",
        "41": "heme-platelets",
        "45": "heme-reticulocytes",
        "36-10": "heme-lymphoid",
        "36-18A": "heme-lymphoid",
        "21-7r": "heme-film",
        "21-7w": "heme-leukocytes",
        "29-2": "heme-anemia",
        "17-16A": "heme-aplasia",
        "17-16B": "heme-aplasia",
        "17-16C": "heme-aplasia",
    }
    for k, f in read(REF / "atlas.json").items():
        if k in {"7-11d", "1-1H", "14-11A", "14-11B", "21-7r", "25-5A", "28-5"}:
            continue
        lesson = targets.get(k, targets.get(k.split("-")[0]))
        if not lesson or len(figures[lesson]) >= 2 * len(lessons[lesson]["sections"]):
            continue
        figures[lesson].append(
            illustration(doc, f["box"], f["label"] + " · " + f["context"])
        )
    doc.close()
    atlas = book(5)
    for row in private("extra-atlas", []):
        r = row.get("box", row)
        if isinstance(r, list):
            r = dict(zip(["page", "x", "y", "width", "height"], r))
        if row["lessonId"] in lessons:
            figures[row["lessonId"]].insert(0, illustration(atlas, r, row["label"]))
    atlas.close()
    books = {}
    for row in private("chem-blood-figures", []):
        idx = row["source"]
        if idx not in books:
            books[idx] = book(idx)
        if row["lessonId"] in lessons:
            figures[row["lessonId"]].append(
                illustration(books[idx], row["box"], row["label"])
            )
    for doc in books.values():
        doc.close()
    mapping = {}
    for lesson, views in figures.items():
        topics = lessons[lesson]["sections"]
        blocks = [[] for _ in topics]
        for v in views:
            available = [i for i in range(len(topics)) if len(blocks[i]) < 3]
            if not available:
                break

            def related(i, v=v, topics=topics, blocks=blocks):
                w = words(v["label"])
                return (
                    5 * len(w & words(topics[i]["title"]))
                    + len(w & words(topics[i]["body"])),
                    -len(blocks[i]),
                    -i,
                )

            blocks[max(available, key=related)].append(v)
        mapping[lesson] = blocks
    return mapping


def assemble():
    # Reserve distinct candidates for forms within the same discipline. AMT has nine areas.
    slots = collections.defaultdict(list)
    for key in bank["amtForm"] + sum(bank["forms"], []):
        q = sources[key]
        slots[q["area"]].append(q)
    figures = add_figures()
    # Only exact AMT work-area matches are allowed when splitting related specialties.
    domains = {q["lessonId"]: q["amtArea"] for q in bank["cases"] if q["pool"] == "amt"}
    order = sorted(candidates, key=lambda x: (x[0], x[3]["id"]))
    prior = collections.defaultdict(list)
    index = []
    items = []
    for priority, ref, method, q in order:
        normalized = set(re.findall(r"\w+", q["stem"].casefold()))
        similar = False
        for previous in prior[tuple(sorted(x.casefold() for x in q["options"]))]:
            if len(normalized & previous) / max(1, len(normalized | previous)) > 0.7:
                similar = True
                break
        if similar:
            skips["near duplicate"] += 1
            continue
        prior[tuple(sorted(x.casefold() for x in q["options"]))].append(normalized)
        lesson = q["lessonId"]
        area = lessons[lesson]["area"]
        eligible = [
            s
            for s in slots[area]
            if s["pool"] != "amt" or s["amtArea"] == domains.get(lesson)
        ]
        if ref[0] == "Harr plate" and int(ref[1]) % 3 != 0:
            eligible = []
        if eligible:
            slot = min(
                eligible, key=lambda r: (r["lessonId"] != lesson, r["pool"] != "amt")
            )
            slots[area].remove(slot)
            q["slot"] = slot["id"]
        if priority == 0 and not q.get("slot"):
            skips["surplus mock"] += 1
            continue
        if lesson in figures:
            terms = words(q["stem"] + " " + q["options"][0])
            matches = [
                f
                for block in figures[lesson]
                for f in block
                if words(f["label"]) & terms
            ]
            if matches:
                q["reviewImages"] = matches[:2]
        pool = sources[q["slot"]]["pool"] if "slot" in q else "study"
        items.append(q)
        index.append(
            [
                q["id"],
                ref[0],
                "/".join(map(str, ref[1:])),
                area,
                lesson,
                method,
                pool,
                q.get("slot", ""),
                len(q.get("images", [])),
                int(not q["explanation"].startswith("Review ")),
            ]
        )
    # A comparison must show all required panels in the order the stem names.
    included = {q["id"]: q for q in items}
    for row in index:
        q = included[row[0]]
        companion = editorial.get(row[0], {}).get("prependImageFrom")
        if companion:
            q["images"] = included[companion]["images"] + q["images"]
            row[8] = len(q["images"])
    if not items:
        raise ValueError("No local study items were prepared")
    for q in items:
        if len(set(x.casefold() for x in q["options"])) != 4 or not all(q["options"]):
            raise ValueError("An editorial repair changed option integrity")
    pack = {"version": 1, "items": items, "figures": figures}
    keep = {
        f["id"]
        for q in items
        for f in (q.get("images", []) + q.get("reviewImages", []))
    }
    keep.update(
        f["id"]
        for sections in figures.values()
        for section in sections
        for f in section
    )
    # Exclude superseded and unreferenced renderings from this import.
    (work / "unused-views").mkdir(exist_ok=True)
    for p in out.glob("*.webp"):
        if p.stem not in keep:
            p.replace(work / "unused-views" / p.name)
    (out / "bank.json").write_text(
        json.dumps(pack, ensure_ascii=False, separators=(",", ":"))
    )
    with open(work / "applied.csv", "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "ID",
                "Source",
                "Location",
                "Area",
                "Lesson",
                "Link type",
                "Pool",
                "Replaced slot",
                "Images",
                "Rationale",
            ]
        )
        writer.writerows(index)
    print("Sources", collections.Counter(row[1] for row in index))
    print("By pool", collections.Counter(row[6] for row in index))
    print("By subject", collections.Counter(row[3] for row in index))
    print("Holds", skips)
    print(
        "Lesson figures",
        len(figures),
        sum(len(block) for groups in figures.values() for block in groups),
    )
    print(
        "Question figures",
        sum(row[-2] for row in index),
        "Reasoning",
        sum(row[-1] for row in index),
    )


if __name__ == "__main__":
    from_views()
    other_items()
    assemble()
