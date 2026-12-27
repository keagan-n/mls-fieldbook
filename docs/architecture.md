# Architecture and persistent contracts

## Offline library

The compiler reads `content/textbooks.json` for the public set,
`content/library-lessons.json` for conditional lessons, `content/mock-exams.json`
for migrated questions and historical form references, and `content/history.json`
for version-1 compatibility. Separate content digests reject drift. No former
lesson body, question, key, drill text or source link is in the historical index.
`app/generated.json` is embedded in the renderer after validation.

`caseIndex` and `topicIndex` resolve progress. `byId` and `lessonMap` contain only
available work. A selected study bank replaces the included questions before
the shell mounts. Validated local items must match their transcription and
approved prompt image bytes before admission.
Before the first screen, `installLocalLibrary` checks each eligible item and
resolves this version's lessons against the selected bank. A practice lesson
needs its full set of assigned questions in the right subject. An illustrated reading needs all its verified figure references. A local crop must match both the reviewed lookup and its byte digest. Only then are
reading, search, topic practice and recall connected. The original assignment remains in
`caseIndex` for saved records. The UI uses the current assignment in memory.
The desktop store keeps all original local records. Reload after a library
switch or update to construct a new catalog. The lesson definitions and
page mappings are public. Original illustrations and question text stay local.

The nine included lessons stay readable with examples. With a selected bank,
their cases and recall prompts leave the active indexes. The search cache uses
the new reading objects. Known IDs still validate old sessions, notes and
reading lists. Coverage and accuracy use active practice only. A locked or
unreadable bank has no active questions. Public cases appear only without a selected bank.

The original form index exists only to recover a saved session or result from an earlier version. Study accepts each reviewed question independently. Slot, area and original option indices remain part of the match. The app checks restored plate prompts against a second text fingerprint and the same image bytes. An unavailable item cannot be replaced by a similar item.

The existing version-1 plan is the active selection. The optional alternatePlan stores the other credential’s subjects, topics, date and size. Both targets share one answer log. Attempts recorded as Exam remain historical and never count as study answers. See [study coverage](exam-guides.md) and [learning design](learning.md).

## Renderer

`app/main.tsx` mounts the shell and controls stylesheet order. The shell owns
the current workspace, lesson detours, confirmations and desktop menu events.
Features consume the shell context and call domain functions. Shared controls
live in components. Platform adapters handle storage and the optional preload bridge.
Core imports neither React nor native APIs. ESLint checks those boundaries.

| Change | Start here |
| --- | --- |
| Adaptive case selection and spacing | app/core/adaptive.ts and schedule.ts |
| First pass, review and submission | app/core/study.ts |
| Profile types and import validation | app/core/profile.ts and validateProfile.ts |
| Browser persistence and download | app/platform/storage.ts and app/shell/useProfile.ts |
| Clock reconciliation after wake | app/shell/useSessionClock.ts |
| Practice UI and keyboard actions | app/features/practice/Practice.tsx |
| Lessons and reading list | app/features/lessons and app/core/reading.ts |
| Update banner and prompts | app/features/updates and app/platform/desktop.ts |

Study commits each checked answer once. Timed modes commit selected answers
at final submission or expiry. The deadline is absolute. A late action expires
the session at its deadline even if the clock callback ran late. The stored
pick is an original option index, with zero the key. Each item's order maps the
displayed letters to those indices.

## Data and desktop trust

The desktop uses `fieldbook://study/index.html` and one local profile per OS
user. The storage key is `mls-fieldbook.profile.v1`. Older exports can omit newer
optional fields. Parse and validate before replacing state. A read failure
disables automatic writes. When the only missing records are recognizable local
case IDs, the app retains the exact saved bytes in a separate recovery state.
It validates every reference against the proposed library before activation.
Other invalid data still permits temporary study. Starting fresh requires an
explicit confirmation and replaces only the profile key. All profile writes
check for changes since the last successful read or save.
Changing the origin, OS profile location, IDs or answer semantics requires a
migration and legacy fixture tests.

The isolated preload reads the saved snapshot for an install. The renderer
first checks the exact serialized bytes and validates against the library.
The main process separately checks size, structure and active exam restrictions,
then writes and rereads a private backup before installer handoff. Only the main
process selects download targets. It authenticates release metadata, verifies
asset sizes and digests, and acknowledges the next launch. Preserve the embedded
public key, product ID and stable asset names across updates.

Local packaging disables updates. Public builds use the independent
[archive verifier](../desktop/README.md) and [release checks](updates.md).
