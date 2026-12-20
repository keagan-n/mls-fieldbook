# MLS Fieldbook

Private, offline study software for medical laboratory scientist candidates preparing for ASCP or AMT. Pick the sections you want to study and keep going for as long as you like. There is no account, daily quota or required study schedule.

![MLS Fieldbook section picker with Chemistry, Hematology and Blood banking selected](docs/images/sections.png)

## Open the app

Download one file from the [private releases](https://github.com/keagan-n/mls-fieldbook/releases). The packaged versions include the study material and runtime. No separate Node.js or Python installation is needed.

| Computer | File | How to open |
| --- | --- | --- |
| Windows x64 | `MLS-Fieldbook-Windows-x64-Setup.exe` | Run Setup. It installs for your Windows user and adds Start menu and desktop shortcuts. |
| Mac with Apple silicon | `MLS-Fieldbook-Mac-Apple-Silicon.zip` | Unzip and move **MLS Fieldbook** into Applications. |
| Intel Mac | `MLS-Fieldbook-Mac-Intel.zip` | Unzip and move **MLS Fieldbook** into Applications. |
| Either desktop | `MLS-Fieldbook-Portable.html` | Save the single file to a permanent folder and open it locally in a desktop browser. |

These are private preview builds. Windows Setup is unsigned. The Mac builds have local ad hoc signatures and lack Apple notarization. If your computer blocks a build, use the portable copy on a permitted device. Keep security settings enabled. A release includes a SHA-256 file to check download integrity.

**Keep a backup.** Open **Progress → Export progress** to save a private JSON file. Use **Restore backup** to move to another device, desktop edition or browser. Restore replaces the current profile after confirmation. A portable copy uses the browser's local storage and may lose access to it if you change its path, clear browser data or use a private window. Back up first. Keep notes free of patient or identifiable information.

## Study in one sitting

1. Open **Study**. Chemistry, Hematology and Blood banking are preselected. Choose any combination or **Select all**. Use the credential button to change the exam, enter an optional date or hide choices while making a prediction.
2. Choose **Start practice** or **Start with a lesson**. Mark a guess with **I’m unsure**. Check the answer to see the deciding evidence and compare the alternatives. Use **Read lesson** for the concept and a worked example.
3. Choose **Practice this lesson** for three related cases. From there, continue to the next lesson or go back to mixed questions. The app revisits weak topics in the selected sections. **Save & exit** keeps your place. **Finish & review** counts checked work.
4. Open **Library** to search any lesson, use recall prompts, try calculations and reference ranges or build a custom set. **Progress** shows first attempts, repeats, notes and topics to revisit. You can read or practice any of them directly.
5. Use **Exams** for a full rehearsal. A timed session keeps running when you leave or close the app. Review flagged questions before submission if there is time. Explanations appear after submission.

In a question, use **A–D** to choose an option and **Enter** to check or advance. **F** toggles a timed flag. **⌘ K** or **Ctrl K** focuses the library search.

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

- `npm run dev` starts a local UI preview. `npm run portable` creates the self-contained HTML file. See [desktop packaging and verification](desktop/README.md).
- `tools/content.py` validates authored JSON under `content/`, joins questions to lessons and builds deterministic exam forms. The generated library stays out of Git. See the [editorial workflow](docs/content.md).
- `app/core/` contains the TypeScript scheduler, session transitions, calculations, backup validation and library. `app/views/` and `app/components/` implement the React UI. Python runs at build and validation time.
- `npm run check` runs Python tests, Vitest, strict TypeScript checks and the production build. For end-to-end checks with Python Playwright and Chromium installed, run `python3 tests/desktop_preview.py`. Set `PW_CHANNEL=chrome` to use installed Chrome. Pass `release/MLS-Fieldbook-Portable.html` to repeat against the portable copy.

## Privacy and distribution

The app stores one learner profile per local OS user in the desktop build. It runs without a server, cloud account, telemetry or sync. Opening a reference in a separate browser contacts the linked site. The app never needs Google Drive access.

Keep this repository, study material and downloads private. No open-source license has been granted for the project. A public release requires separate content, rights, security and clinical review. Bundled components retain their licenses in [third-party notices](THIRD_PARTY_NOTICES.txt) and the desktop runtime distribution.
