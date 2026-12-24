# Textbook review and publication

Only the supplied textbooks may support study content. The public set paraphrases concepts and uses fresh arithmetic applications. Private practice preserves the local question, all four choices and the numbered explanation. No original book files, licensed question text, learner records, private case IDs or editorial workbooks belong in the public project. Do not add a website or web citation as fallback evidence.

## Question availability

Each launch uses one question bank. Without a configured bank, the public curriculum provides 27 practice questions, 24 mock questions and nine recall prompts. With a matching bank, only eligible library records enter practice and exams. The included nine lessons keep their worked examples as reading material. Their public recall prompts are hidden, including in Study tools and search. Previous scores and notes remain in history.

## Public source record

Page numbers are one-based positions in the supplied PDFs. The source lines in `content/textbooks.json` identify the edition and specific pages for each lesson and case. The text is readable offline without opening a PDF.

| Lesson | Checks | Book and PDF pages |
| --- | --- | --- |
| Transmittance and absorbance | TX101–103 | Bishop et al., Clinical Chemistry, 8th ed., 313–315 |
| Heme and oxygen binding | TX104–106 | Rodak’s Hematology, 5th ed., 142 and 148 |
| Globin chains | TX107–109 | Rodak’s Hematology, 5th ed., 142, 146–147 |
| Antibody chains and binding sites | TX110–112 | Harmening, Modern Blood Banking & Transfusion Practices, 7th ed., 74–75 |
| Blood group sugars | TX113–115 | Harmening, 7th ed., 143–144 |
| Concentration units | TX001–003 | Doucette, Mathematics for the Clinical Laboratory, 3rd ed., 100–101 |
| Mean, median and mode | TX004–006 | Doucette, 3rd ed., 447, 449–451 and 453 |
| Variance and standard deviation | TX007–009 | Doucette, 3rd ed., 447, 456–457 and 460 |
| Coefficient of variation | TX010–012 | Doucette, 3rd ed., 456 and 467–468 |

Each of the nine lessons has four sections, a worked example, a second walkthrough and a recall check. Each of the 27 questions has four distinct answers and four explanations. The first stored choice is the key. The interface shuffles display position only. Independent editorial passes checked the cited pages, distractors, formulas and arithmetic. TX109 was narrowed to avoid two defensible answers. TX108 no longer gives away TX109. TX003 and TX012 now spell out the reasoning for the closest distractor. TX005 specifies the full list of results, TX112 names the basic IgG structure and the equal-layer example states the fixed-wavelength assumption. Related practice questions can teach the next concept. Timed sets defer feedback to submission. **Clinical review pending.**

## Short mock questions

The public questions in `content/mock-exams.json` use the same source rule and four-choice contract as regular practice. The ASCP and AMT guides only inform pacing. The table lists the source pages across both forms. Each question has its own precise reference after submission.

| Textbook | ASCP IDs | AMT IDs | PDF pages |
| --- | --- | --- | --- |
| Bishop, 8th ed. | SPK001, SPK005, SPK009 | MTK003, MTK007, MTK011 | 313, 315–316, 327 |
| Rodak, 5th ed. | SPK002, SPK006, SPK010 | MTK002, MTK006, MTK010 | 142, 146–147 |
| Harmening, 7th ed. | SPK003, SPK007, SPK011 | MTK004, MTK008, MTK012 | 74–75, 143–144 |
| Doucette, 3rd ed. | SPK004, SPK008, SPK012 | MTK001, MTK005, MTK009 | 100–101, 447, 449–450, 457, 460, 467 |

The local forms use 54 separate text-only questions from BOC Study Guide (7th ed.), Harr (4th ed.) and Success! (4th ed.). The editorial check compared each prompt, all four options, its numbered key and rationale against the printed question and answer pages. The private match includes its original exam slot. Only fingerprints, subject and source positions are included in the form references. The [form list](exam-guides.md) shows the coverage and limits. No professional MLS review has taken place.

## Updated lessons for existing libraries

The [additional lessons](lessons.md#lessons-with-a-matching-library) use new explanations of specific passages from the supplied editions. Each has four sections, a worked example, a separate three-step exercise and a recall prompt. The references identify the teaching pages and the relevant book question and key pages. They use one-based PDF pages. Success! chapter files have separate pagination.

The review connects 44 lessons to 163 local practice questions. Each lesson requires every assigned case. No case serves two chapters. The two additional readings require the matching edition for their illustrations. Of 820 eligible private cases, the remaining 657 are available under the corresponding book and subject. A correct source match by itself does not settle a clinical dispute. Thirteen additional cases were withheld for terminology, symbol, rationale or source conflicts. Clinical sign-off remains outstanding.

## Optional textbook illustrations

The public download contains only placement information. Twenty-two local illustrations are available in eleven lessons with a matching bank and editions. The captions identify the figure, table or list and PDF page. Thirteen arrows across ten illustrations can be toggled for study. No scored prompt uses these annotations.

| Lesson | Reference | What was checked |
| --- | --- | --- |
| Transmittance and absorbance | Bishop, PDF pp. 313–314, Figs. 5.3, 5.4A and 5.4D | Beam labels, layer percentages, axes and the second nonzero point |
| Heme and oxygen binding | Rodak, PDF p. 142, Figs. 10-1 and 10-2 | Four heme labels and the central iron |
| Globin chains | Rodak, PDF p. 146, Fig. 10-6B | The axes, birth marker and beta–gamma crossing |
| Antibody chains | Harmening, PDF p. 74, Table 3-5 | Header and complete heavy-chain row. The drawing on p. 75 lost part of its structure during a render check and stays out. |
| Blood group sugars | Harmening, PDF pp. 143–144, Figs. 6-3 through 6-6 | Type 2 precursor, terminal sugar, H, A and B labels |
| Optical components | Bishop, PDF p. 316, Fig. 5.5 | Light source, optical path, labels and display |
| Fluorescence | Bishop, PDF p. 327, Fig. 5.12 | Both spectral curves and their axes |
| Epithelial cells | Brunzel, PDF pp. 191 and 195, Table 8-8 and Fig. 8-31 | Two separate drawings and the indicated lipid droplet |
| Casts | Brunzel, PDF pp. 196, 198 and 200, Figs. 8-33, 8-40 and 8-41B | Outline, magnification, panel letter and two arrows |
| Crystals | Brunzel, PDF p. 215, Figs. 8-79 and 8-80 | Individual plate and needle cluster, magnification and endpoints |
| Scientific names | Bailey & Scott, PDF p. 21, chapter 1 | Complete list of taxonomic ranks without adjacent paragraphs |

Do not promote archival coordinates or earlier lesson placements into this list. A replacement must pass a rendered comparison at its actual display size. Verify the label, arrow endpoint and absence of neighboring material. A missing volume cannot fall back to a similarly named imported image.

## How availability works

- `content/history.json` preserves metadata for 140 former lessons, 1,814 former questions, 140 recall IDs and 80 additional drills. The old text, keys, explanations, exercise data, images and web references are absent. Prior exam slots preserve historical assignments and identify the original role of a local item. No old form is active.
- `tools/content.py` validates the public source, history, eligible private fingerprints and local illustration mappings against separate digests before generating `app/generated.json`. A new JSON file, a self-declared status or a new URL cannot activate material. Keep the lock unchanged until a reviewer has compared every edited field to a specific page. A digest detects edits. It cannot establish truth.
- `app/core/studyMatches.json` contains only fingerprints and source positions. Each digest binds a local ID, original assignment, study role, stem, ordered options, explanation and ordered neutral prompt images. Each record contains the book number, question page, key page and any required WebP digests. Never commit the underlying items or the private decision ledger.
- Local matches are for personal practice. Keep mock assignments separate. Ignore automatically chosen feedback and lesson figures. If an image required by an item is missing or changed, hold the entire item. Display the book and page after submission. Show no additional prompt arrows.
- History validation resolves the old and current IDs. Study, timed practice and review use the active set only. A retired session keeps its saved answers and absolute deadline. The learner can discard that session without erasing past logs or notes. Never silently regrade, auto-reset or relabel an old answer.
- The desktop packaging check compares the prepared build with its content and assets. The archive verifier independently checks the actual file list, source labels, reserved pools and history shape. An earlier installed app and older release archives retain their original content.

## Required review before expanding the set

1. Trace each claim, condition, answer and explanation to its exact passage and edition. Inspect symbols, units and figures on the rendered page. Check that the passage is sufficient, including when a sentence spans pages. A keyword hit is only a search aid.
2. Recalculate all quantities and check dimensions. Read the stem without its choices. Solve it independently and explain why each alternative fails. Withhold a case if a reasonable reading permits two answers or if a key disagrees with its explanation.
3. Keep wording, transcription and clinical currency separate. A qualified MLS reviewer should record the independent answer, competing interpretation, limits, page, decision and review date. Unresolved or date-sensitive claims remain out. Keep review notes private.
4. For a new concept use a new ID. Do not reuse an earlier ID for different content. Recheck post-answer visibility, image relationships, stored option indices, topic filters and all affected historical profiles. See [writing and image guidance](content-revamp.md).
5. Refresh the source lock only for the reviewed version. Run `npm run content`, `python3 -m tools.catalog`, `npm run check` and the [browser and native checks](testing.md). Compare the counts with the actual available pool. Keep the clinical review notice visible.
