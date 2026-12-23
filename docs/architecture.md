# Architecture and persistent contracts

## Offline library

The five authored directories under `content/` feed `tools/content.py`.
It checks references, lessons, four ordered choices and rationales, then assigns
case pools and deterministic forms. The generated `app/generated.json` is read
as raw text by `app/core/library.ts` and embedded by Vite. The desktop packager
also reads it to derive the exact approved HTTPS reference list. Rebuild after
source changes so both consumers see the same library.

The study pool supports ordinary practice. Delayed checks follow spacing rules.
Full ASCP and AMT forms have reserved pools. A more specific feedback lesson
can differ from the original ASCP grouping. Preserve that grouping when
maintaining forms. See [content](content.md) and [learning design](learning.md).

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
