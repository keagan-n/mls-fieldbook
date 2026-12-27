"""The build must never fall back to unreviewed teaching material."""

import json
import unittest
from collections import Counter
from copy import deepcopy
from pathlib import Path

from tools.content import (
    compile_content,
    study_bundle,
    validate_extensions,
    validate_study_topics,
)


class Retirement(unittest.TestCase):
    def test_no_fallback_in_any_pool(self):
        data = study_bundle(compile_content())
        self.assertEqual(len(data["lessons"]), 9)
        self.assertEqual(len(data["cases"]), 27)
        for lesson in data["lessons"]:
            self.assertEqual(
                lesson["cases"],
                [q["id"] for q in data["cases"] if q["lessonId"] == lesson["id"]],
            )
            self.assertEqual(len(lesson["cases"]), 3)
        self.assertTrue(
            all(
                q["pool"] == "study" and q["id"].startswith("TX") for q in data["cases"]
            )
        )
        self.assertEqual([len(f) for f in data["forms"]], [12])
        self.assertEqual(len(data["amtForm"]), 12)
        self.assertEqual(len(data["mockCases"]), 24)
        self.assertEqual(
            set(data["forms"][0] + data["amtForm"]),
            {q["id"] for q in data["mockCases"]},
        )
        self.assertEqual(
            [len(f["entries"]) for f in data["libraryExams"]], [13, 13, 13, 15]
        )
        for key in ("guide", "amtGuide"):
            self.assertEqual(len(data[key]), 0, key)
        self.assertNotRegex(json.dumps(data), r"(?i)https?://|www\.")
        history = data["history"]
        self.assertEqual(len(history["topics"]), 140)
        self.assertEqual(sum(t["sectionCount"] for t in history["topics"]), 600)
        self.assertEqual(len(history["drills"]), 80)
        self.assertEqual(
            Counter(q["pool"] for q in history["cases"]),
            {"study": 1014, "checkpoint": 290, "exam": 300, "amt": 210},
        )
        self.assertFalse(
            set(history["amtForm"]).intersection(i for f in history["forms"] for i in f)
        )
        self.assertEqual([len(f) for f in history["forms"]], [100] * 3)
        self.assertEqual(len(history["amtForm"]), 210)
        self.assertNotRegex(
            json.dumps(history),
            r'"(stem|options|why|sources|body|table|images|prompt|solution)"\s*:',
        )

    def test_study_topics_reject_unverified_or_conflicting_links(self):
        topic = dict(
            id="ascp-che-one",
            title="One",
            group="Chemistry",
            area="Chemistry",
            requires=["key"],
        )
        validate_study_topics([topic], {"key"}, set())
        for rows in (
            [dict(topic, requires=[])],
            [dict(topic, requires=["missing"])],
            [topic, dict(topic, id="ascp-che-two")],
            [dict(topic, stem="extra")],
            [dict(topic, id="ascp-che-reserved")],
        ):
            with self.assertRaises(ValueError):
                validate_study_topics(rows, {"key"}, {"ascp-che-reserved"})

    def test_study_index_contains_only_digests_and_page_positions(self):
        raw = Path(__file__).resolve().parents[1] / "app/core/studyMatches.json"
        data = json.loads(raw.read_text(encoding="utf8"))
        self.assertEqual(len(data), 956)
        # One item on this pair of pages has a conflicting printed rationale.
        # The earlier list missed it despite a hold in the narrative report.
        self.assertNotIn(
            "be33fd62ba15b4d24e8f0c873e0faf76e3b096defe4fa80da845e9364149db3e", data
        )
        for digest, (source, question, key, *images) in data.items():
            self.assertRegex(digest, r"^[0-9a-f]{64}$")
            self.assertIn(
                source, (1, 16, 19, 21, 22, 27, 28, 31, 33, 34, 35, 36, 37, 41)
            )
            self.assertTrue(all(type(x) is int and x > 0 for x in (question, key)))
            self.assertLessEqual(len(images), 8)
            for value in images:
                self.assertRegex(value, r"^[0-9a-f]{64}$")

    def test_library_lessons_cannot_claim_unchecked_or_shared_practice(self):
        data = compile_content()
        chapters = data["libraryLessons"]
        self.assertEqual({l["area"] for l in chapters}, set(data["areas"]))
        practice = [l for l in chapters if not l.get("readingOnly")]
        self.assertEqual(len(chapters), 59)
        self.assertEqual(len(practice), 45)
        self.assertEqual(sum(len(l["requires"]) for l in practice), 167)
        a, b = practice[:2]
        for keys in (
            [],
            ["x" * 64] * 3,
            a["requires"][:2],
            a["requires"] + [b["requires"][0]],
        ):
            with self.assertRaises(ValueError):
                validate_extensions(
                    [dict(a, requires=keys), b],
                    set(a["requires"] + b["requires"]),
                    [],
                    set(),
                )
        with self.assertRaises(ValueError):
            validate_extensions(
                [dict(a, readingOnly=True, requires=[])], set(), [], set()
            )
        candidate = deepcopy(data)
        candidate["libraryLessons"][0]["sections"][0]["body"] = "Revised"
        with self.assertRaises(ValueError):
            study_bundle(candidate)

    def test_new_or_edited_material_needs_explicit_review(self):
        data = compile_content()
        for key in (
            "lessons",
            "cases",
            "guide",
            "amtGuide",
            "forms",
            "amtForm",
            "mockCases",
            "libraryExams",
        ):
            candidate = deepcopy(data)
            candidate[key].append(
                {"id": "a", "verified": True, "sources": ["Book, p. 1"]}
            )
            with self.assertRaises(ValueError):
                study_bundle(candidate)
        for key in ("topics", "cases", "drills"):
            candidate = deepcopy(data)
            candidate["history"][key][0]["body"] = "Unverified"
            with self.assertRaises(ValueError):
                study_bundle(candidate)
