# MLS Fieldbook desktop

The desktop app embeds the compiled renderer in a sandboxed Electron window. Study progress stays in a separate local desktop profile. On macOS it normally lives under `~/Library/Application Support/MLS Fieldbook`. The single-instance lock prevents a second desktop window overwriting the same profile. Export a backup before updating.

## Build and verify

Run from the project root with a compatible Node environment and Python 3.11 or newer. The first install and packaging run require network access. Packager downloads the pinned runtime, so the desktop install skips Electron’s postinstall download.

```sh
npm ci
npm run check
npm --prefix desktop ci --ignore-scripts
npm --prefix desktop test
npm --prefix desktop run smoke
npm --prefix desktop run package
node desktop/verify.mjs
```

The fixture test checks isolated renderer storage, module loading and restricted paths. The smoke test builds a temporary copy containing the real study content and a separate test script. It chooses a topic, starts a session, checks an answer, saves the related lesson, reloads, resumes and verifies a real backup download with the reading list and practice selection in a temporary profile. Both tests delete their temporary workspaces on exit. On Apple silicon with Rosetta already installed, run `npm --prefix desktop run smoke -- --x64` to exercise the Intel app as well. The release packager never appends the test code.

The verifier checks the complete contents of `app.asar`, the version, the allowed references and the exact bytes of the renderer and main process. It verifies the Mac signature and CPU type on macOS and checks the executable architecture for a Windows target. Run a separate clean installation test on each supported platform before broader distribution.

## Prepare desktop downloads

Close the app before rebuilding. A packaging run replaces only its target folder under `release/`. On Apple silicon the following commands generate both Mac archives and a Windows x64 folder from the same production build. Windows cross-packaging can require additional platform tools for optional icon and executable metadata editing.

```sh
npm --prefix desktop run package
node desktop/verify.mjs darwin-arm64
ditto -c -k --sequesterRsrc --keepParent "release/MLS Fieldbook-darwin-arm64/MLS Fieldbook.app" release/MLS-Fieldbook-Mac-Apple-Silicon.zip
npm --prefix desktop run intel
node desktop/verify.mjs darwin-x64
ditto -c -k --sequesterRsrc --keepParent "release/MLS Fieldbook-darwin-x64/MLS Fieldbook.app" release/MLS-Fieldbook-Mac-Intel.zip
npm --prefix desktop run windows
node desktop/verify.mjs win32-x64
python3 desktop/installer.py
```

Windows installer generation requires NSIS 3. Use the `MAKENSIS` environment variable if its compiler is outside your PATH. Some installations also need `NSISDIR`. Setup installs under the current user's LocalAppData and registers shortcuts and uninstall information under that account. Uninstall targets explicitly listed app files, leaving the study profile and exported backups in place.

The Mac builds use local ad hoc signatures and have no Apple notarization. The Windows executable and installer are unsigned. Operating systems may block transferred copies. The Help menu opens the repository’s latest release. Updates are manual.

## Bundle boundaries

Packager stages only the manifest, runtime entry point, one-way menu preload, generated reference list, third-party notices, HTML and regular web assets. It omits original question JSON, source maps, PDFs, research notes, backups and test fixtures. The compiled app contains its study text and answer keys. An ASAR archive provides no confidentiality.

The renderer uses [Electron’s custom protocol API](https://www.electronjs.org/docs/latest/api/protocol) with a restricted path list, sandboxing, isolated context, no Node integration and a content security policy. It denies permission requests and prevents in-app navigation and popups. The renderer can open only exact HTTPS URLs drawn from the compiled reference lists. Native menu events expose no Electron or filesystem handles to the renderer. The native Help menu links directly to the repository release page. Following a link contacts that site. See [Electron’s security recommendations](https://www.electronjs.org/docs/latest/tutorial/security).
