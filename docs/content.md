# Authoring and reviewing content

## Boundaries

Author original explanations, examples, data and plausible distractors. Use exam outlines to identify objectives and authoritative public references to verify each inference. Do not import live items, recalls, textbook wording, scans, private files or learner records. A private build still requires permission for any material it distributes. Keep source review notes, credentials and identifying details out of the repository and release. The 2026 mappings and known coverage limits are in [exam guides](exam-guides.md).

Every item should test one defensible best answer under the conditions given. Distinguish measured from calculated values, name the relevant method or specimen and provide enough units and limits to support the decision. For facility-specific choices, supply the rule in the question. Flag changes in regulations and effective dates for review. Focus microbiology on interpreting findings and reporting limitations.

## File layout

| Directory | Purpose |
| --- | --- |
| `content/lessons` | Lessons with stable IDs, an objective, at least four teaching sections, two worked cases and a separate recall prompt. The `cases` list preserves each ASCP item’s original grouping for exam assembly. |
| `content/practice` | Regular study cases, including the pool used by custom practice and timed sets. Each has an explicit `lessonId`. |
| `content/checkpoints` | Separate delayed checks with different data, reasoning cues or contexts. They should assess the same underlying principle. |
| `content/questions` | Items reserved for three ASCP forms. The compiler allocates all 300 cases deterministically. An optional `lessonId` can link feedback to a more specific lesson in the same subject without changing the exam grouping. |
| `content/amt` | Dedicated AMT cases. Stable ID ranges map the seven study sections to nine AMT work areas. |

Each file is a UTF-8 JSON array. Use stable case IDs, exact area names and HTTPS references as title and URL pairs. The first row of each optional table contains headings. The first option is the key in source. Keep all four rationales in the same order as their options. The renderer permutes presentation order for each attempt and stores the original option index. Avoid references to answer letters in a rationale. Keep a case ID tied to the same learning task and answer semantics across releases. Plan a profile migration before removing or reusing IDs.

Write each section around a decision the learner has to make. Explain the underlying mechanism, the observation it predicts and what would make an interpretation unsafe. Use `example.prompt` and `example.solution` to model one decision. Change a key finding or context for `walkthrough.prompt`. Its `steps` array has at least three different explanations that show how to get from the evidence to a conclusion, including any limits on that conclusion. The `recall` exercise asks the learner to retrieve the principle independently. Keep these examples separate from scored items and exam content.

An advanced lesson uses `buildsOn` to point to a core lesson in the same subject and an empty `cases` array. This creates two-way links in the reader and preserves the full mock forms. The three priority subjects have at least eight regular cases and two delayed checks for each advanced lesson. Refresh [the lesson index](lessons.md) with `python3 -m tools.catalog` after editing. Use `npm run check` to validate the generated index and packaged content.

A lesson is a teaching unit. A case is a scored attempt. Recall prompts, calculation exercises and exam range checks have separate histories. Add calculation generators in `app/core/calculations.ts` and reference exercises in `app/core/intervals.ts`. Each exercise needs a corresponding lesson. Add independent test calculations with explicit units and demonstrated rounding.

## Review checklist

1. Identify the learning objective, the deciding finding, the closest alternative and the reason it fails. Confirm the cited source actually supports that distinction and applies to the stated setting and date.
2. Have a qualified reviewer independently solve the case with the choices hidden. Recalculate every numeric result, conversion and rounding rule, including distractors. Verify the explanation matches the key. Record disputed IDs outside the distributed material.
3. Inspect for item-writing clues, implausible options, similar cases on the same form and cues leaked by headings. Check antigen capitalization and symbol rendering. Confirm tables remain readable at the minimum desktop width.
4. Run `npm run check`. The compiler rejects malformed sources, duplicate IDs and stems, broken mappings and invalid pools. Tests check coverage, separation of forms and review timing. These checks cannot establish clinical truth or question difficulty.
5. Exercise the new lesson in the packaged preview, including its case feedback, return navigation and saved progress. Update counts in the README if they change. Leave the clinical review notice in place until a qualified reviewer signs off.

## Current status

The bank has structural tests and source links. It still needs independent item-by-item clinical review, feedback from learners and empirical checks of difficulty, discrimination and reliability. Reassess the exam specifications and reference dates before a new release. Any public edition also needs a separate origin and rights review for content and assets.
