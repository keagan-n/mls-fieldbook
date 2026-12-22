# Build MLS Fieldbook for your desktop

If you already have a packaged copy of MLS Fieldbook, open it directly. These launchers are for developers rebuilding the desktop app from source. They build a local copy with the in-app updater disabled so it cannot overwrite your changes. For automatic update checks, [install a published desktop build](../README.md#download-and-install).

## First run

Use a trusted, writable checkout with internet access. Close any running copy of MLS Fieldbook before rebuilding. From the project folder, choose the command for your operating system.

| System | Run | Output under release/ |
| --- | --- | --- |
| macOS | Double-click **Setup.command** or run `bash Setup.command` in Terminal | `MLS Fieldbook-darwin-<arch>/MLS Fieldbook.app` |
| Linux desktop | `bash Setup.command` | `MLS Fieldbook-linux-<arch>/MLS Fieldbook` |
| Windows PowerShell | `.\Setup.ps1` | `MLS Fieldbook-win32-<arch>\MLS Fieldbook.exe` |

The launcher opens the freshly built app. On Linux without a graphical session, open the executable later. Architecture follows the Node process, usually arm64 or x64. Keep the entire output folder together on Windows and Linux. Reopen the app directly between builds. The macOS package uses a local ad hoc signature and has no Apple notarization.

## What the launchers do

1. Check Node, npm and Python. The current dependency graph supports Node 22 from 22.18, Node 24 and Node 26 or newer. Node 24 is the fallback. Python must be at least 3.11. The fallback is Python 3.13.
2. When needed, download [mise v2026.12.14](https://github.com/jdx/mise/releases/tag/v2026.12.14) from GitHub over HTTPS. Check the executable against the platform-specific SHA-256 digest pinned from [GitHub release metadata](https://api.github.com/repos/jdx/mise/releases/tags/v2026.12.14). Use its [Node verification settings](https://mise.jdx.dev/configuration/settings.html) and [precompiled Python builds](https://mise.jdx.dev/lang/python.html). Keep managed runtimes and mise data under `.fieldbook-tools/`. Existing compatible runtimes are reused. The launchers do not require sudo or edit login profiles.
3. Run [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/) with dev dependencies, compile the cases and build the [Vite frontend](https://vite.dev/guide/). Install the desktop lockfile with install scripts disabled to avoid a redundant Electron download. Then package for the host platform. npm and Electron can use normal per-user download caches.

Rebuilding replaces both generated node_modules directories and the current platform's release output. Keep your edits in source files. To refresh downloaded runtimes, move the generated `.fieldbook-tools/` folder out of the project while setup is closed, then rerun.

## Troubleshooting

- macOS and Linux need Bash, curl and either shasum or sha256sum for bootstrap. macOS also uses codesign. Linux needs a desktop environment with Electron-compatible shared libraries.
- Windows needs PowerShell with local script execution permitted. On managed machines, use the organization's approved script policy. The launcher provides a temporary python3 command for environments where only python.exe exists.
- For a checksum error, stop and compare the pinned release and asset digest with GitHub. Keep validation enabled. For network errors, ensure your network allows GitHub release downloads, mise, Node, npm and Electron.
- If a build fails, run the launcher from your terminal to keep the error visible. First check the earliest failing command. If a lockfile is missing or disagrees with its package manifest, restore the matching pair from the same source revision.

Checks on this implementation included Bash syntax, a macOS dry run with stand-ins for installation and launch, a simulated corrupted download and PowerShell syntax parsing. The Windows and Linux launchers still need native end-to-end tests.
