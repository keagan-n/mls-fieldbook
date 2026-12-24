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
        rows = []
        for area in bundle["areas"]:
            count = sum(l["area"] == area for l in lessons)
            group = [q for q in cases if q["area"] == area]
            pools = [
                sum(q["pool"] == pool for q in group)
                for pool in ("study", "checkpoint", "exam", "amt")
            ]
            counts = [count, *pools, len(group)]
            rows.append(counts)
            label = "Urinalysis and body fluids" if area == "Urinalysis" else area
            self.assertIn(
                "| " + label + " | " + " | ".join(map(str, counts)) + " |", text
            )
        totals = [sum(row[i] for row in rows) for i in range(6)]
        self.assertIn(
            "| **Total** | " + " | ".join(f"**{n:,}**" for n in totals) + " |", text
        )
        self.assertIn(
            f"{sum('table' in q for q in cases)} cases with tables",
            text.split("## What is included")[-1].split("| Section")[0],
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
