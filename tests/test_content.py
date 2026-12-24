"""Release checks that guard educational and structural invariants."""

import json
import unittest
from collections import Counter
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

from desktop.installer import generate
from tools.content import (
    AREAS,
    AMT_AREAS,
    ROOT,
    assemble,
    assemble_forms,
    compile_content,
    index_lessons,
    validate_common,
    validate_table,
)


from legacy_fixture import legacy_fixture, load


class LegacyStructure(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bundle = legacy_fixture()
        cls.bank = {q["id"]: q for q in cls.bundle["cases"]}

    def test_history_uses_original_slots(self):
        history = compile_content()["history"]
        for key in ("forms", "amtForm"):
            self.assertEqual(self.bundle[key], history[key])

    def test_forms_are_reserved(self):
        self.assertEqual(len(self.bank), len(self.bundle["cases"]))
        seen = set()
        for form in self.bundle["forms"]:
            self.assertEqual(len(form), 100)
            self.assertTrue(seen.isdisjoint(form))
            seen.update(form)
            cases = [self.bank[key] for key in form]
            self.assertTrue(all(q["pool"] == "exam" for q in cases))
            counts = Counter(q["area"] for q in cases)
            self.assertEqual(set(counts), set(AREAS))
            for a in AREAS[:4]:
                self.assertEqual(counts[a], 20)
            self.assertEqual(sorted(counts[a] for a in AREAS[4:]), [6, 7, 7])
            self.assertEqual(
                Counter(q["level"] for q in cases),
                {"Foundation": 30, "Application": 40, "Challenge": 30},
            )
            self.assertGreaterEqual(sum("table" in q for q in cases), 15)
        self.assertEqual(len(seen), 300)
        self.assertEqual(seen, {i for i, q in self.bank.items() if q["pool"] == "exam"})
        self.assertTrue(seen.isdisjoint(self.bundle["amtForm"]))
        self.assertEqual(
            self.bundle["forms"],
            assemble_forms(
                [q for q in reversed(list(self.bank.values())) if q["pool"] == "exam"]
            ),
        )

    def test_review_links_preserve_saved_exam_forms(self):
        # The original form group belongs to the lesson's cases array.
        # A later, narrower teaching link must not change a saved exam.
        owners, lessons = index_lessons(self.bundle["lessons"])
        exam = [q for q in self.bank.values() if q["pool"] == "exam"]
        original = [dict(q, lessonId=owners[q["id"]]) for q in exam]
        for q in original:
            q.pop("formGroup", None)
        self.assertEqual(assemble_forms(original), self.bundle["forms"])
        for q in exam:
            self.assertEqual(q["area"], lessons[q["lessonId"]]["area"])
            self.assertEqual(q.get("formGroup", q["lessonId"]), owners[q["id"]])
        self.assertEqual(self.bank["B59"]["lessonId"], "blood-graft")
        exam_source = load("questions")
        for fields in [
            {"lessonId": "missing"},
            {"lessonId": "chem-acid"},
            {"formGroup": "blood-graft"},
        ]:
            malformed = [
                dict(q, **fields) if q["id"] == "B59" else q for q in exam_source
            ]
            with self.subTest(fields=fields), self.assertRaisesRegex(ValueError, "B59"):
                assemble(malformed, [], self.bundle["lessons"], amt=load("amt"))

    def test_amt_separate_work_areas(self):
        form = self.bundle["amtForm"]
        self.assertEqual(len(set(form)), 210)
        self.assertTrue(all(self.bank[i]["pool"] == "amt" for i in form))
        counts = Counter(self.bank[i]["amtArea"] for i in form)
        self.assertEqual(
            counts,
            {
                a: n
                for (_, _, _, _, a), n in zip(
                    AMT_AREAS, (44, 38, 32, 10, 7, 22, 16, 26, 15)
                )
            },
        )

    def test_every_lesson_has_both_practice_and_transfer(self):
        for l in self.bundle["lessons"]:
            with self.subTest(lesson=l["id"]):
                linked = [q for q in self.bank.values() if q["lessonId"] == l["id"]]
                n = Counter(q["pool"] for q in linked)
                self.assertGreaterEqual(n["study"], 3)
                self.assertGreaterEqual(n["checkpoint"], 1)
                if l["area"] in AREAS[:3]:
                    levels = Counter(q["level"] for q in linked if q["pool"] == "study")
                    self.assertGreaterEqual(levels["Foundation"], 2)
                    self.assertGreaterEqual(levels["Application"], 2)
                    self.assertGreaterEqual(levels["Challenge"], 2)
                    self.assertGreaterEqual(n["checkpoint"], 2)
                    # The fixed AMT rehearsal covers the original core. Extension
                    # lessons expand practice without altering the timed forms.
                    if "buildsOn" in l:
                        self.assertGreaterEqual(n["study"], 8)
                        self.assertFalse(l["cases"])
                    else:
                        self.assertGreaterEqual(n["amt"], 1)

    def test_extensions_link_to_core_lessons(self):
        for subject in AREAS[:3]:
            chapters = [l for l in self.bundle["lessons"] if l["area"] == subject]
            self.assertGreaterEqual(len(chapters), 30)
            self.assertGreaterEqual(sum("buildsOn" in l for l in chapters), 5)
            self.assertGreaterEqual(sum("buildsOn" not in l for l in chapters), 25)
        core = next(l for l in self.bundle["lessons"] if l["id"] == "chem-acid")
        child = {**core, "cases": [], "id": "chem-extra", "buildsOn": "chem-acid"}
        index_lessons([core, child])
        for fields in [
            {"buildsOn": "missing"},
            {"buildsOn": "chem-extra"},
            {"area": "Hematology"},
            {"buildsOn": None},
        ]:
            with self.assertRaises(ValueError):
                index_lessons([core, {**child, **fields}])
        grandchild = {**child, "id": "chem-extra-more", "buildsOn": "chem-extra"}
        with self.assertRaises(ValueError):
            index_lessons([core, child, grandchild])

    def test_lessons_teach_with_distinct_cases(self):
        seen = {" ".join(q["stem"].casefold().split()) for q in self.bank.values()}
        for chapter in self.bundle["lessons"]:
            with self.subTest(lesson=chapter["id"]):
                self.assertGreaterEqual(len(chapter["sections"]), 4)
                self.assertGreaterEqual(len(set(chapter["walkthrough"]["steps"])), 3)
                for key in ("example", "walkthrough", "recall"):
                    prompt = " ".join(chapter[key]["prompt"].casefold().split())
                    self.assertNotIn(prompt, seen)
                    seen.add(prompt)

    def test_incomplete_lesson_rejected(self):
        chapter = next(l for l in self.bundle["lessons"] if l["id"] == "chem-acid")
        w = chapter["walkthrough"]
        for override in [
            {"sections": chapter["sections"][:3]},
            {"walkthrough": None},
            {"walkthrough": dict(w, steps=w["steps"][:2])},
            {"walkthrough": dict(w, steps=["One", "Two", "  Two  "])},
            {"walkthrough": dict(w, steps=["One", "Two", "   "])},
            {"walkthrough": dict(w, prompt=chapter["example"]["prompt"])},
            {"walkthrough": dict(w, prompt=chapter["recall"]["prompt"])},
        ]:
            with self.subTest(keys=override.keys()), self.assertRaises(ValueError):
                index_lessons([dict(chapter, **override)])

    def test_active_textbook_choices(self):
        active = compile_content()["cases"]
        for q in active:
            with self.subTest(case=q["id"]):
                # Rh and Kell antigens are case sensitive (e/E and k/K).
                normalize = (
                    str.strip
                    if q["area"] == "Blood banking"
                    else lambda s: s.strip().casefold()
                )
                self.assertEqual(len({normalize(s) for s in q["options"]}), 4)
                self.assertTrue(all(len(s.strip()) > 8 for s in q["why"]))
                self.assertNotIn("all of the above", str(q["options"]).lower())
                self.assertNotIn("none of the above", str(q["options"]).lower())
        # The position of the correct answer is randomized at presentation.
        # Excess length can also become a cue. Catch large bank-wide shifts.
        for area in AREAS:
            rows = [q for q in active if q["area"] == area]
            if not rows:
                continue
            longer = sum(
                len(q["options"][0]) > max(map(len, q["options"][1:])) for q in rows
            )
            self.assertLess(longer / len(rows), 0.45, area)

    def test_malformed_lesson_and_metadata_rejected(self):
        lesson = deepcopy(self.bundle["lessons"][0])
        with self.assertRaises(ValueError):
            index_lessons([lesson, lesson])
        for url in [
            "javascript:bad",
            "http://example.org",
            "https://x:y@example.org/private",
            "https://drive.google.com/file/d/private",
            "https://example.org:1234/",
            "https://localhost/path",
        ]:
            with self.subTest(url=url), self.assertRaises(ValueError):
                validate_common(dict(lesson, sources=[["bad", url]]))
        for bad in [[], [["Header"]], [["A", "B"], ["one"]], [["A", "B"], ["x", " "]]]:
            with self.assertRaises(ValueError):
                validate_table(bad, "test")

    def test_choices_require_arrays(self):
        exam = load("questions")
        for field in ("options", "why"):
            for value in ("abcd", dict.fromkeys("abcd")):
                with (
                    self.subTest(field=field, value=value),
                    self.assertRaisesRegex(ValueError, f"invalid {field}"),
                ):
                    assemble(
                        [dict(exam[0], **{field: value}), *exam[1:]],
                        [],
                        self.bundle["lessons"],
                        amt=load("amt"),
                    )

    def test_output_is_portable(self):
        bundle = json.dumps(compile_content(), ensure_ascii=False)
        for private in [
            "drive.google.com",
            "file://",
            "@gmail.com",
            "/Users/",
            "localhost",
            ".local-archive",
        ]:
            self.assertNotIn(private, bundle)
        self.assertLess(len(bundle.encode()), 4_000_000)


class WindowsInstaller(unittest.TestCase):
    def test_generation_for_private_user_only(self):
        with TemporaryDirectory() as temp:
            folder = Path(temp)
            (folder / "resources").mkdir()
            (folder / "resources/app.asar").touch()
            (folder / "MLS Fieldbook.exe").touch()
            script = generate(folder, folder.parent / "fixture.exe")
            self.assertIn("RequestExecutionLevel user", script)
            self.assertIn("SetShellVarContext current", script)
            self.assertIn(r'Delete "$INSTDIR\resources\app.asar"', script)
            self.assertNotIn("RMDir /r", script)
            self.assertIn('"/FIELDUPDATE="', script)
            self.assertIn("IfSilent 0 reject", script)
            self.assertIn("WaitForSingleObject", script)
            self.assertIn(r'Rename "$Previous" "$INSTDIR"', script)
            self.assertLess(
                script.index("File /r"), script.index('Rename "$INSTDIR" "$Previous"')
            )
            self.assertLess(
                script.index('Rename "$Stage" "$INSTDIR"'),
                script.index(r'Delete "$Previous\resources\app.asar"'),
            )

            self.assertNotIn("HKLM", script)
            self.assertNotIn("$APPDATA", script)
            (folder / "bad$name").touch()
            with self.assertRaises(ValueError):
                generate(folder, folder.parent / "fixture.exe")

    def test_archive_stays_excluded(self):
        exclusions = (ROOT / ".gitignore").read_text().splitlines()
        for path in (
            "release/",
            ".local-archive/",
            ".fieldbook-tools/",
            "research/",
            "app/generated.json",
        ):
            self.assertIn(path, exclusions)


if __name__ == "__main__":
    unittest.main()
