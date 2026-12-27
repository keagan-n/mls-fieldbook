"""Keep the reader-facing index and local illustration links in sync."""

import re
import unittest
from pathlib import Path

from tools.catalog import DESTINATION, render
from tools.content import ROOT, compile_content


class ReaderGuide(unittest.TestCase):
    def test_lesson_index(self):
        self.assertEqual(
            DESTINATION.read_text(encoding="utf-8"),
            render(compile_content()),
            "Rebuild the lesson index with python3 -m tools.catalog",
        )

    def test_readme_coverage(self):
        bundle = compile_content()
        text = (ROOT / "README.md").read_text(encoding="utf-8")
        lessons, cases = bundle["lessons"], bundle["cases"] + bundle["mockCases"]
        section = text.split("## What is included")[1].split("## Study materials")[0]
        self.assertEqual(len({q["id"] for q in cases}), len(cases))
        self.assertEqual(sum("table" in q for q in cases), 0)
        self.assertIn(
            f"**{len(lessons)} lessons and {len(cases)} study questions**", section
        )
        rows = []
        for area in bundle["areas"]:
            count = sum(lesson["area"] == area for lesson in lessons)
            questions = sum(q["area"] == area for q in cases)
            if count or questions:
                rows.append(f"| {area} | {count} | {questions} |")
        rows.append(f"| **Total** | **{len(lessons)}** | **{len(cases)}** |")
        self.assertEqual(
            [line for line in section.splitlines() if line.startswith("| ")][2:], rows
        )

    def test_documentation_links(self):
        sources = [
            *ROOT.glob("*.md"),
            ROOT / "desktop/README.md",
            *ROOT.glob("docs/*.md"),
        ]
        for source in sources:
            text = source.read_text(encoding="utf-8")
            for target in re.findall(r"\]\(([^)\s]+)\)", text):
                if target.startswith(("https://", "http://", "#")):
                    continue
                file = source.parent / Path(target.split("#")[0])
                self.assertTrue(file.is_file(), f"{source.name} links to {target}")
                if file.suffix == ".png":
                    with file.open("rb") as f:
                        self.assertEqual(f.read(8), b"\x89PNG\r\n\x1a\n")
