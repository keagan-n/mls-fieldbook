# MLS Fieldbook desktop

The desktop app embeds the compiled renderer in a sandboxed Electron window. Study progress stays in a separate local desktop profile. On macOS it normally lives under `~/Library/Application Support/MLS Fieldbook`. The single-instance lock prevents a second desktop window overwriting the same profile. The in-app updater backs up progress automatically. Export a separate copy before a manual install.

Both editions use unencrypted local study data by default. The standard build can explicitly open the separate encrypted store with `--encrypted-library`. For one-time setup, later edition-specific links and recovery, see [Local study library](../docs/private-library.md). Books and banks stay outside the application archive and progress export.

## Build and verify

Run from the project root with a compatible Node environment and Python 3.11 or newer. The first install and packaging run require network access. Packager downloads the pinned runtime, so the desktop install skips Electron’s postinstall download.

```sh
npm ci
npm run check
npm --prefix desktop ci --ignore-scripts
npm --prefix desktop test
npm --prefix desktop run smoke
npm --prefix desktop run package -- --local
node desktop/verify.mjs --local
```

The local flag produces a source build without an updater. Use it when developing or working on a fork. The fixture test checks isolated renderer storage, module loading and restricted paths. The smoke test builds a temporary copy containing the real study content and a separate test script. It chooses a topic, starts a session, checks an answer, saves the related lesson, reloads, resumes and verifies a real backup download with the reading list and practice selection in a temporary profile. Both tests delete their temporary workspaces on exit. On Apple silicon with Rosetta already installed, run `npm --prefix desktop run smoke -- --x64` to exercise the Intel app as well. The release packager never appends the test code.

The verifier checks the complete contents of `app.asar`, the version, the allowed references and the exact bytes of the renderer and main process. It verifies the Mac signature and CPU type on macOS and checks the executable architecture for a Windows target. Run a separate clean installation test on each supported platform before broader distribution.

## Optional portable ZIP

After building the renderer, run these commands on the appropriate host. ZIP packaging verifies the staged application first. The portable edition keeps a separate per-user profile and requires manual app replacement for updates. It has no access to the installed edition's encrypted library. Supply local materials separately on each device.

```sh
npm --prefix desktop test -- --portable
npm --prefix desktop run smoke -- --portable
node desktop/package.mjs --portable
node desktop/verify.mjs darwin-arm64 --portable
node desktop/package.mjs --portable --windows --x64
node desktop/verify.mjs win32-x64 --portable
```

Use `--x64` on macOS for an Intel ZIP and verify `darwin-x64`. Use the standard edition with updates enabled for automatic delivery of curriculum changes. The optional encrypted fixture is `npm --prefix desktop test -- --encrypted-library` and can require OS authorization.

## Prepare desktop downloads

Install the Mac command-line developer tools for the native update helper. Close the app before rebuilding. A packaging run replaces only its target folder under `release/`. On Apple silicon the following commands generate both Mac archives and a Windows x64 folder from the same production build. Windows cross-packaging can require additional platform tools for optional icon and executable metadata editing.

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

The Mac builds use local ad hoc signatures and have no Apple notarization. The Windows executable and installer are unsigned. Operating systems may block transferred copies. The signed update manifest authenticates in-app downloads after the first install. See [how to sign, verify and publish](../docs/updates.md#publishing-a-release). OS signing is separate.

### End-to-end update check

Run `npm --prefix desktop run test:update` on macOS after packaging for the host. On Apple silicon with Rosetta installed, use `npm --prefix desktop run test:update -- --x64` after preparing the Intel build. The test runs a disposable predecessor with an isolated learner profile, a temporary key and a signed local copy of the release. It saves an answered public case and lesson, defers the automatic prompt, requests the update from Help and installs the production app into a temporary directory. After launch it checks the version, code signature, archive, automatic backup, case feedback and reading list.

Run `npm --prefix desktop run test:update -- --library` separately for a synthetic study pack and book. The pack contains no matching practice questions. The test checks that public questions stay unavailable, a lesson can be saved and marked as read, and the local pack, book and progress survive the update after the input folder is removed. Both tests remove their own workspace on success and print its location on failure.

After publication, add `--live` after the npm argument separator to exercise the same path using the public manifest and real download instead of the test key and archive. Use a matching local build of that release. The shipping app contains no fixture or endpoint override.

For Windows, use a disposable x64 test account. Run Setup, answer a case, save a related lesson, save and exit the session and export your profile. Install a newer signed release through the app. Confirm the same profile, backup bytes, registry version, shortcuts and automatic relaunch. Check cancellation, behavior with a locked file, manual reinstall, and retention of data on uninstall. A cross-build on a Mac cannot confirm those Windows behaviors.

## Bundle boundaries

Packager stages only the manifest, runtime entry point, scoped preload bridge, local library modules, region mappings and sandboxed PDF.js renderer, release updater modules and public key when enabled, generated reference list, third-party notices, HTML and regular web assets. It omits original question JSON, source maps, PDFs, research notes, backups and test fixtures. The compiled app contains its study text and answer keys. An ASAR archive provides no confidentiality.

The renderer uses [Electron’s custom protocol API](https://www.electronjs.org/docs/latest/api/protocol) with a restricted path list, sandboxing, isolated context, no Node integration and a content security policy. It denies permission requests, popups and navigation except for a reload of the same local document. The study screens show offline reference titles and cannot open external sites. Native menu events expose no Electron or filesystem handles to the renderer. The native updater checks a fixed GitHub release endpoint separately from the renderer and permits no caller-supplied URLs, commands or paths. The native Help menu can also open the repository release page. Following a link contacts that site. See [Electron’s security recommendations](https://www.electronjs.org/docs/latest/tutorial/security).
