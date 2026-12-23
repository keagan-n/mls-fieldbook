# MLS Fieldbook

A React desktop app for ASCP and AMT medical laboratory scientist exam prep. Choose your sections and move between lessons and practice at your own pace.

[Get the desktop app](#download-and-install) · [Update an installed copy](#updating-fieldbook) · [Take the tour](#desktop-tour) · [Browse 140 lessons](docs/lessons.md) · [See the exam coverage](#what-is-included)

## Download and install

Choose your computer below. The downloads are public and work without a GitHub account. Each standard download includes the public curriculum of 140 lessons and 1,814 cases. Personal libraries and progress stay on the learner’s device. No terminal, development tools or separate account are needed to study.

| Download | Install |
| --- | --- |
| [**Windows · x64**](https://github.com/keagan-n/mls-fieldbook/releases/latest/download/MLS-Fieldbook-Windows-x64-Setup.exe) | Run Setup. Leave **Run MLS Fieldbook** selected on the last screen. Setup adds a Start menu entry and a desktop shortcut. |
| [**Mac · Apple silicon**](https://github.com/keagan-n/mls-fieldbook/releases/latest/download/MLS-Fieldbook-Mac-Apple-Silicon.zip) | Open the ZIP, drag **MLS Fieldbook** into Applications and open it. |
| [**Mac · Intel**](https://github.com/keagan-n/mls-fieldbook/releases/latest/download/MLS-Fieldbook-Mac-Intel.zip) | Open the ZIP, drag **MLS Fieldbook** into Applications and open it. |

Mac downloads require macOS 13 or newer. On a Mac, [About This Mac](https://support.apple.com/en-us/116943) identifies the chip or Intel processor. The [latest release](https://github.com/keagan-n/mls-fieldbook/releases/latest) also has the version, notes and checksums. GitHub’s green Code menu downloads source files for developers.

These builds are unsigned on Windows and ad hoc signed without Apple notarization on Mac. [Windows SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) or [macOS Gatekeeper](https://support.apple.com/en-us/102445) may warn or block a download. Keep system protections enabled. Only install software from a trusted source.

![MLS Fieldbook section picker with Chemistry, Hematology and Blood banking selected](docs/images/sections.png)

## Updating Fieldbook

**Upgrading from 0.3.0 or earlier?** Finish any timed session and quit Fieldbook. [Download the current app](#download-and-install) once. On Windows, run Setup again under the same account. On Mac, replace the older app in Applications. Reopen Fieldbook and check **Progress**. You can keep your existing profile without uninstalling.

**Standard releases from 0.4.0 onward** check GitHub when you open the app. When a release is available, choose **What’s new** on Study to review the changes. **Update and restart** verifies the download, saves a backup and reopens the app. **Later** lets you keep working. Installation waits until a timed session ends.

Local previews and portable builds need manual replacement. The standard Mac ZIP supports in-app updates. The separately named portable ZIP uses its own profile.

For a manual check, use **Check for updates** at the bottom of Study or in the **Help** menu. Press **Alt** on Windows to reveal the menu bar. You can still study without a connection.

<details>
<summary>See an example update and find your backups</summary>

![Example of an available release with the changes, download size, Later and Update and restart controls](docs/images/update.png)

**Progress → Manage data** lets you keep, restore or reset study progress. Normal updates preserve it automatically. If a local library is unavailable, reconnect it or choose **Start fresh** and confirm **Reset progress**. Resetting leaves the installed library and previous backups in place. No manual export is required.

**Progress → Open update backups** opens the folder of automatic snapshots from previous in-app updates. **Export progress** saves a copy wherever you choose. Use **Restore backup** if progress is missing or you move to another computer. Restore replaces your current progress after confirmation. Keep these files private and omit patient information from notes. See [updates and recovery](docs/updates.md) for help.

</details>

## Desktop tour

| Tab | When to use it |
| --- | --- |
| **Study** | Start a long session, pick specific topics, add lessons to your reading list or resume. |
| **Library** | Look up a lesson, practice a skill or build a set with a fixed number of cases. |
| **Exams** | Practice pacing on your selections or take a complete ASCP or AMT rehearsal. |
| **Progress** | Revisit missed and uncertain answers, find saved cases and notes, or back up your work. |

### 1. Pick a starting point

Open **Study → Start practice** to begin with Chemistry, Hematology and Blood banking. Select any combination of sections or **Select all**. The credential button at the top right lets you switch between ASCP and AMT, set an optional exam date and turn on **Hide choices until I’m ready**.

To focus your practice, open **Choose topics**. Expand a subject, choose **Select group** or pick individual topics across 33 groups. Try **Acid–base disorders**, **CBC accuracy and red cell indices** and **Antibody identification panels**. That gives you three lessons and 35 regular practice cases. Search one at a time, check **Selected**, then choose **Use 3 topics**. **To revisit** narrows the list to concepts that need work. **Use whole sections** brings back your previous mix.

| Choose topics across sections | Open any lesson or start focused practice |
| --- | --- |
| ![Three topics selected in the topic picker](docs/images/topics.png) | ![Study page with three lesson shortcuts and 35 practice cases](docs/images/focused.png) |

### 2. Add lessons as you go

Use **Study → Add lessons** to build a reading list across all seven sections. Pick titles in order, then choose **Add lessons** with the number you selected. The list is saved on this computer. **View list** lets you open, move or remove a lesson. These changes leave your question mix alone.

While practicing, choose **Add lessons** or open **Reading list → Add lessons**. After checking an answer, **Save lesson** adds that question’s lesson with one click. Open a saved lesson and choose **Back to question** to return. Your selected answer stays in place.

| Your next lessons on Study | Open and reorder lessons during practice |
| --- | --- |
| ![Study page with three saved lessons below the sections](docs/images/reading-home.png) | ![A reading list over a practice question with controls to move and add lessons](docs/images/reading-practice.png) |

### 3. Learn a concept, then try it

Choose **Start with a lesson** in Study or search **Library → Lessons**. The [lesson index](docs/lessons.md) lists every objective and its case count. Each lesson explains the concepts, shows a worked example and walks through the reasoning in a second case. A recall prompt gives you a chance to explain the key idea before revealing the answer. **Mark as read** records reading separately from question performance. Choose **Exit lesson** or press Escape to return without marking the lesson read. **End lesson practice** keeps checked answers and asks before discarding an unchecked choice.

| Search all 140 lessons | Follow your chosen order |
| --- | --- |
| ![Searchable library with lessons and learning objectives](docs/images/library.png) | ![Acid–base lesson with the selected chapters on the left](docs/images/lesson.png) |

In **Acid–base disorders**, two patients have the same sodium and bicarbonate values. What changes when their chloride results differ? Calculate both gaps before reading the three steps, then explain which finding still needs an explanation.

![Two acid–base cases with the same bicarbonate and a three-step comparison of their anion gaps](docs/images/walkthrough.png)

Several lessons let you change a value or test a pattern. Predict the outcome first, then check what changed.

| Chemistry | Hematology | Blood banking |
| --- | --- | --- |
| ![Adjust bicarbonate and carbon dioxide to predict respiratory compensation](docs/images/acid-base.png) | ![Change the red cell count to explore the calculated indices](docs/images/indices.png) | ![Compare possible answers against a simplified antibody panel](docs/images/panel.png) |
| Predict compensation | Explore red cell indices | Interpret a panel |

<details>
<summary>Explore three more interactive examples</summary>

Follow **Go deeper** from a related core lesson or search the titles in Library. Use **Review the basics** to return to the underlying concept.

| Oxygen affinity | Hemoglobin separation | Plasma exchange |
| --- | --- | --- |
| ![Compare oxygen saturation at a fixed pressure](docs/images/affinity.png) | ![Compare two simplified separation patterns](docs/images/band-patterns.png) | ![Change the volume in a model of target removal](docs/images/exchange.png) |

</details>

### 4. Keep going without losing your place

Choose **Practice this lesson** for three related cases. Mark guesses with **I’m unsure**, then **Check answer**. Compare the reasoning behind each choice and add a review note. **Read lesson → Back to question** returns to the same feedback. After three cases, take **Next lesson** when one remains, or use **Next question** to keep practicing your selection.

| Try the recall prompt | Review the reasoning behind an answer |
| --- | --- |
| ![Recall explanation and controls for the next lesson](docs/images/recall.png) | ![Practice feedback with the answer rationale and lesson controls](docs/images/feedback.png) |

Practice adapts to recent mistakes, uncertainty and past attempts. A small selection eventually repeats cases. A fresh check on a studied topic can appear after a gap of at least a day. **Save & exit** holds your place and lets you edit topics. **Finish & review** counts checked cases. There is no daily quota.

### 5. Practice a specific skill or try a timer

In **Library → Study tools**, try concept recall, calculations or reference ranges. **Custom practice** gives you control over topics, difficulty, number of cases, feedback timing and filters such as **Unseen**, **Missed**, **Unsure**, **Saved** and **Due**.

**Exams → Timed set** uses your Study selection. **Full practice exam** covers the entire exam outline even when you are focusing on one topic. Answer every case and review flags before submitting if time remains. Explanations appear after submission. **Closing the app does not stop a timer.**

| Build a short set | Choose a timed set or full exam |
| --- | --- |
| ![A two-case timed set using two chemistry topics](docs/images/custom.png) | ![Exam options and timed length choices](docs/images/exams.png) |

### 6. Decide what to work on next

**Progress → What to revisit** links directly to lessons and practice. First attempts, repeat answers and fresh checks after a gap are shown separately. Open **Review & notes** to find saved work. The screenshots use a temporary learner profile.

![Progress with first-attempt results and the option to read or practice each weak topic](docs/images/progress.png)

<details>
<summary>Keyboard shortcuts</summary>

Use **A–D** to choose an option and **Enter** to check or advance. **F** toggles a timed flag. Use **⌘** on Mac or **Ctrl** on Windows with **K** to focus library search, **1–4** for the four tabs, **,** for preferences or **Shift S** to export a backup.

</details>

## What is included

Chemistry, Hematology and Blood banking account for 90 lessons and 1,288 cases. Each of the 15 advanced lessons in these subjects includes eight regular cases and two delayed checks.

The app contains 140 lessons with 280 worked examples and 1,814 original four-choice cases, including 469 cases with tables. Each case has an explanation for each choice and a linked lesson. The 290 delayed checks and 510 full-exam cases have their own pools. The study tools add 140 recall prompts, 23 variable calculation exercises and 57 reference targets, counted separately from cases.

| Section | Lessons | Regular practice | Delayed checks | ASCP forms | AMT form | Cases |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chemistry | 30 | 250 | 80 | 60 | 38 | 428 |
| Hematology | 30 | 250 | 80 | 60 | 42 | 432 |
| Blood banking | 30 | 250 | 80 | 60 | 38 | 428 |
| Microbiology | 13 | 78 | 13 | 60 | 26 | 177 |
| Urinalysis and body fluids | 10 | 50 | 10 | 20 | 15 | 95 |
| Immunology | 11 | 50 | 11 | 20 | 7 | 88 |
| Lab operations | 16 | 86 | 16 | 20 | 44 | 166 |
| **Total** | **140** | **1,014** | **290** | **300** | **210** | **1,814** |

The three ASCP practice forms each use 100 cases and 150 minutes. The AMT form uses 210 cases, 210 minutes and a separate nine-area breakdown. See [exam guide mapping and limits](docs/exam-guides.md) and [learning design and evidence](docs/learning.md).

**Scope.** This is independent educational software. Clinical and item-level editorial review is pending. Adaptive practice uses transparent rules and author-assigned difficulty. Scores cannot predict certification results. The material does not provide medical advice or replace supervised microscopy, hands-on training, institutional procedures or official exam information.

## Study materials on this device

The public app works immediately. If you already have an authorized encrypted library, choose **Progress → Import library**, enter its password and choose the `.mlsbooks` file. Review the counts before choosing **Use library and reload**. The standard app remembers the key for your OS account. System authorization can still appear after an update. **Export library** creates a separate encrypted file and leaves out original PDFs unless you select them.

A configured desktop copy uses the local library automatically in Study, lessons and timed practice. Select your subject and start as usual. Images appear with their questions or explanations. Click an image to enlarge it. Progress exports omit the source files, question text and images. Restore the same library before moving progress with local questions to another device.

The [storage design and tests](docs/private-library.md#how-the-transfer-works) show how Brotli compression, authenticated encryption and offline figure rendering work together. No private library ships with the app. See the [content and wording specification](docs/content-revamp.md) and [private library guide](docs/private-library.md).

## Develop locally

Start with the [contributor guide](CONTRIBUTING.md) for the [architecture](docs/architecture.md), [development environment](docs/development.md) and [test matrix](docs/testing.md).

Use the [automatic setup scripts](docs/setup.md) to provision missing runtimes locally, build and launch. With a compatible Node environment and Python 3.11 or newer already present, run these commands from the repository root.

```sh
npm ci
npm run check
npm --prefix desktop ci --ignore-scripts
npm --prefix desktop run package -- --local
npm --prefix desktop run smoke
node desktop/verify.mjs --local
```

- `npm run dev` starts a local renderer preview for development. See [desktop packaging and verification](desktop/README.md).
- To prepare the public desktop builds, follow [release packaging](desktop/README.md) and [signing and publication](docs/updates.md#publishing-a-release). Pushing a commit alone leaves installed apps unchanged.
- `tools/content.py` validates authored JSON under `content/`, joins questions to lessons and builds deterministic exam forms. The generated application library stays out of Git. After editing content, refresh the lesson index with `python3 -m tools.catalog`. See the [editorial workflow](docs/content.md).
- `app/core/` contains the TypeScript scheduler, session transitions, calculations, backup validation and library. `app/shell/`, `app/features/` and `app/components/` implement the React UI. Python runs at build and validation time.
- `npm run check` checks formatting and lint, then runs Python tests, Node.js updater tests, Vitest, strict TypeScript checks and the production build. For end-to-end checks with Python Playwright and Chromium installed, run `python3 tests/desktop_preview.py`. Set `PW_CHANNEL=chrome` to use installed Chrome. For native menus, persistence and a real download, use the desktop smoke test.

## Privacy and distribution

The app stores one learner profile per local OS user in the desktop build. It runs without a server, cloud account, telemetry or sync. Release builds check GitHub for a small signed release file on startup and periodically while open. The app downloads an installer only on request. These requests expose normal connection information such as your IP address to GitHub. No answers, study history, notes, or backup files are sent. Opening a reference launches the system browser and contacts that site. The app never needs Google Drive access.

The project and downloads are public. No open-source license has been granted for the project or its educational content. Keep personal backups, notes and patient information out of GitHub. Read the [review status](docs/public-review.md) for limitations, including clinical validation and content permissions. Bundled components retain their licenses in [third-party notices](THIRD_PARTY_NOTICES.txt) and the desktop runtime distribution.
