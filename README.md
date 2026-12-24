# MLS Fieldbook

A React desktop app for ASCP and AMT medical laboratory scientist exam prep. Choose your sections and move between lessons and practice at your own pace.

[Get the desktop app](#download-and-install) · [Update an installed copy](#updating-fieldbook) · [Take the tour](#desktop-tour) · [Browse textbook lessons](docs/lessons.md) · [See the exam coverage](#what-is-included)

## Download and install

Choose your computer below. The downloads are public and work without a GitHub account. This checkout contains the textbook rebuild. Previously published downloads keep their earlier curriculum until a new release is installed. Personal libraries and progress stay on the learner’s device. No terminal, development tools or separate account are needed to study.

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

**Study** opens the sections with available material. Use **Choose topics** for focused work or **Add lessons** for a reading list. Open **Library** to read a chapter and its textbook references. **Exit lesson** or Escape takes you back to the screen you came from. **End lesson practice** asks before dropping an unchecked answer.

| Pick lessons | Practice and check your reasoning |
| --- | --- |
| ![Library with the new book-based lessons](docs/images/library.png) | ![A checked answer with its explanation and source control](docs/images/feedback.png) |

**Exams** offers short ASCP and AMT mock exams with their own questions. Choose a form, flag questions and revise answers before submitting. The timer keeps its deadline if you leave. For a timed set based on your selected topics, use **Timed set**. **Progress** shows current coverage, earlier attempts and your notes. If a saved session contains retired questions, discard that session to start a new one. Your recorded answers stay in history.

[See the mock exam picker](docs/images/exams.png) · [See progress and recent results](docs/images/progress.png)

## What is included

The public curriculum contains **9 lessons, 18 worked examples, 9 recall prompts, 27 regular practice cases and 24 questions in two short mock exams**. There are 0 cases with tables. Each public question has four explanations. Check the edition and PDF page in the lesson references or in the feedback after answering. The public wording and numerical examples are new applications of the cited book passages. The [source and review record](docs/content.md) describes the checks and limitations.

| Section | Lessons | Regular practice | Delayed checks | ASCP mock questions | AMT mock questions | All questions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chemistry | 1 | 3 | 0 | 3 | 3 | 9 |
| Hematology | 2 | 6 | 0 | 3 | 3 | 12 |
| Blood banking | 2 | 6 | 0 | 3 | 3 | 12 |
| Microbiology | 0 | 0 | 0 | 0 | 0 | 0 |
| Urinalysis and body fluids | 0 | 0 | 0 | 0 | 0 | 0 |
| Immunology | 0 | 0 | 0 | 0 | 0 | 0 |
| Lab operations | 4 | 12 | 0 | 3 | 3 | 18 |
| **Total** | **9** | **27** | **0** | **12** | **12** | **51** |

**Clinical review pending.** This is an independent educational preview. The available set covers a small part of the curriculum. Scores do not predict certification results. See [exam scope](docs/exam-guides.md) and [how practice works](docs/learning.md).

## Study materials on this device

The public app works immediately. If you already have an authorized encrypted library, choose **Progress → Import library**, enter its password and choose the `.mlsbooks` file. Review the counts before choosing **Use library and reload**. The standard app remembers the key for your OS account. System authorization can still appear after an update. **Export library** creates a separate encrypted file and leaves out original PDFs unless you select them.

**Already imported a compatible library?** Install a build containing the textbook revision and reopen it under the same account. The app selects library questions automatically for practice and exams. Only one question bank is active at a time. Keep your existing library and progress. **Progress → Study library** shows the number of additional lessons and eligible questions.

| Material available on this device | Lessons | Practice cases | Short mocks | Mock questions | Lesson illustrations |
| --- | ---: | ---: | ---: | ---: | ---: |
| Public curriculum | 9 | 27 | 2 | 24 | 0 |
| Complete matching practice bank | 53 | 820 | 4 | 54 | 0 |
| Same bank and matching original books | 55 | 820 | 4 | 54 | 22 |

The public bank has 51 questions. Selecting a compatible library replaces the public bank with up to 874 private questions. The nine included lessons remain available for reading and worked examples. Their public practice cases, recall prompts and the two public mock exams leave active study. Earlier scores and notes stay in history.

These counts describe the reviewed editions. A different bank or missing book can reduce them. Eleven lessons have illustrations. Use **Show arrows** where available. Two illustrated lessons cover epithelial cells and scientific names with a recall check. Another 44 library lessons include practice. The complete set has reading in seven subjects and questions in six. Microbiology currently has reading only. See the [lesson index](docs/lessons.md#lessons-with-a-matching-library).

The desktop app checks the selected bank before opening Study, Custom practice and timed sets. If a selected bank is locked or incomplete, the app withholds unavailable questions and never substitutes public ones. The stored count can exceed the available count. A changed key, missing figure or held question stays out of practice. The original library stays intact. Progress exports omit source files, questions and images. Restore a matching library before moving progress with local references to another device.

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
- `tools/content.py` validates authored JSON under `content/`, checks the reviewed textbook set and keeps previous IDs available for saved progress. The generated application library stays out of Git. After editing content, refresh the lesson index with `python3 -m tools.catalog`. See the [editorial workflow](docs/content.md).
- `app/core/` contains the TypeScript scheduler, session transitions, calculations, backup validation and library. `app/shell/`, `app/features/` and `app/components/` implement the React UI. Python runs at build and validation time.
- `npm run check` checks formatting and lint, then runs Python tests, Node.js updater tests, Vitest, strict TypeScript checks and the production build. For end-to-end checks with Python Playwright and Chromium installed, run `python3 tests/desktop_preview.py`. Set `PW_CHANNEL=chrome` to use installed Chrome. For native menus, persistence and a real download, use the desktop smoke test.

## Privacy and distribution

The app stores one learner profile per local OS user in the desktop build. It runs without a server, cloud account, telemetry or sync. Release builds check GitHub for a small signed release file on startup and periodically while open. The app downloads an installer only on request. These requests expose normal connection information such as your IP address to GitHub. No answers, study history, notes, or backup files are sent. Textbook references are offline labels. The app never needs Google Drive access.

The project and downloads are public. No open-source license has been granted for the project or its educational content. Keep personal backups, notes and patient information out of GitHub. Read the [review status](docs/public-review.md) for limitations, including clinical validation and content permissions. Bundled components retain their licenses in [third-party notices](THIRD_PARTY_NOTICES.txt) and the desktop runtime distribution.
