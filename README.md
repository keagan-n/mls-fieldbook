# MLS Fieldbook

A React desktop app for ASCP and AMT medical laboratory scientist exam prep. Choose your sections and move between lessons and practice at your own pace.

## Download and install

Sign in to GitHub with access to this private repository, then choose your computer below. Each download includes the whole app, all lessons and all questions. No terminal, development tools or separate account are needed to study.

| Download | Install |
| --- | --- |
| [**Windows · x64**](https://github.com/keagan-n/mls-fieldbook/releases/latest/download/MLS-Fieldbook-Windows-x64-Setup.exe) | Run Setup. Leave **Run MLS Fieldbook** selected on the last screen. Setup adds a Start menu entry and a desktop shortcut. |
| [**Mac · Apple silicon**](https://github.com/keagan-n/mls-fieldbook/releases/latest/download/MLS-Fieldbook-Mac-Apple-Silicon.zip) | Open the ZIP, drag **MLS Fieldbook** into Applications and open it. |
| [**Mac · Intel**](https://github.com/keagan-n/mls-fieldbook/releases/latest/download/MLS-Fieldbook-Mac-Intel.zip) | Open the ZIP, drag **MLS Fieldbook** into Applications and open it. |

On a Mac, [About This Mac](https://support.apple.com/en-us/116943) identifies the chip or Intel processor. The [latest release](https://github.com/keagan-n/mls-fieldbook/releases/latest) also has the version, notes and checksums. GitHub’s green Code menu downloads source files for developers.

These private builds are unsigned on Windows and ad hoc signed without Apple notarization on Mac. [Windows SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) or [macOS Gatekeeper](https://support.apple.com/en-us/102445) may warn or block a download. Keep system protections enabled. Only install software from a trusted source.

![MLS Fieldbook section picker with Chemistry, Hematology and Blood banking selected](docs/images/sections.png)

**Keep a backup.** Open **Progress → Export progress** to save a private JSON file. Use **Restore backup** to move to another computer. Restore replaces the current profile after confirmation. Keep notes free of patient or identifiable information. To find updates, use **Help → Get the latest desktop release**.

## Study in one sitting

1. Open **Study**. Chemistry, Hematology and Blood banking are preselected. Choose any combination or **Select all**. Use the credential button to change the exam, enter an optional date or hide choices while making a prediction.
2. Choose **Start practice** or **Start with a lesson**. Mark a guess with **I’m unsure**. Check the answer to see the deciding evidence and compare the alternatives. Use **Read lesson** for the concept and a worked example.
3. Choose **Practice this lesson** for three related cases. From there, continue to the next lesson or go back to mixed questions. The app revisits weak topics in the selected sections. **Save & exit** keeps your place. **Finish & review** counts checked work.
4. Open **Library** to search any lesson, use recall prompts, try calculations and reference ranges or build a custom set. **Progress** shows first attempts, repeats, notes and topics to revisit. You can read or practice any of them directly.
5. Use **Exams** for a full rehearsal. A timed session keeps running when you leave or close the app. Review flagged questions before submission if there is time. Explanations appear after submission.

In a question, use **A–D** to choose an option and **Enter** to check or advance. **F** toggles a timed flag. **⌘ K** or **Ctrl K** focuses the library search. Use **⌘** on Mac or **Ctrl** on Windows with **1–4** for the four main pages, **,** for preferences or **Shift S** to export a backup.

## What is included

The app contains 125 lessons and 1,664 original four-choice cases, including 430 cases with tables. Each case has an explanation for each choice and a linked lesson. The 260 delayed checks and 510 full-exam cases have their own pools. The study tools add 125 recall prompts, 23 variable calculation exercises and 57 reference targets, counted separately from cases.

| Section | Lessons | Regular practice | Delayed checks | ASCP forms | AMT form | Cases |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chemistry | 25 | 210 | 70 | 60 | 38 | 378 |
| Hematology | 25 | 210 | 70 | 60 | 42 | 382 |
| Blood banking | 25 | 210 | 70 | 60 | 38 | 378 |
| Microbiology | 13 | 78 | 13 | 60 | 26 | 177 |
| Urinalysis and body fluids | 10 | 50 | 10 | 20 | 15 | 95 |
| Immunology | 11 | 50 | 11 | 20 | 7 | 88 |
| Lab operations | 16 | 86 | 16 | 20 | 44 | 166 |
| **Total** | **125** | **894** | **260** | **300** | **210** | **1,664** |

The three ASCP practice forms each use 100 cases and 150 minutes. The AMT form uses 210 cases, 210 minutes and a separate nine-area breakdown. See [exam guide mapping and limits](docs/exam-guides.md) and [learning design and evidence](docs/learning.md).

**Scope.** This is independent educational software. Clinical and item-level editorial review is pending. Adaptive practice uses transparent rules and author-assigned difficulty. Scores cannot predict certification results. The material does not provide medical advice or replace supervised microscopy, hands-on training, institutional procedures or official exam information.

## Develop locally

Use the [automatic setup scripts](docs/setup.md) to provision missing runtimes locally, build and launch. With a compatible Node environment and Python 3.11 or newer already present, run these commands from the repository root.

```sh
npm ci
npm run check
npm --prefix desktop ci --ignore-scripts
npm --prefix desktop run package
npm --prefix desktop run smoke
node desktop/verify.mjs
```

- `npm run dev` starts a local renderer preview for development. See [desktop packaging and verification](desktop/README.md).
- `tools/content.py` validates authored JSON under `content/`, joins questions to lessons and builds deterministic exam forms. The generated library stays out of Git. See the [editorial workflow](docs/content.md).
- `app/core/` contains the TypeScript scheduler, session transitions, calculations, backup validation and library. `app/views/` and `app/components/` implement the React UI. Python runs at build and validation time.
- `npm run check` runs Python tests, Vitest, strict TypeScript checks and the production build. For end-to-end checks with Python Playwright and Chromium installed, run `python3 tests/desktop_preview.py`. Set `PW_CHANNEL=chrome` to use installed Chrome. For native menus, persistence and a real download, use the desktop smoke test.

## Privacy and distribution

The app stores one learner profile per local OS user in the desktop build. It runs without a server, cloud account, telemetry or sync. Opening a reference or checking for a new release launches the system browser and contacts the linked site. The app never needs Google Drive access.

Keep this repository, study material and downloads private. No open-source license has been granted for the project. A public release requires separate content, rights, security and clinical review. Bundled components retain their licenses in [third-party notices](THIRD_PARTY_NOTICES.txt) and the desktop runtime distribution.
