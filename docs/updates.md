# Desktop updates

## Installing and updating

Download the [desktop app for your computer](../README.md#download-and-install). The public downloads require no GitHub account, Node.js or Python. The first install is subject to normal system security checks. Windows Setup is unsigned and Mac builds use ad hoc signatures without Apple notarization. Keep OS security protections enabled. If a device blocks the app, contact its administrator or wait for an OS-signed release.

**0.3.0 and earlier** need a one-time manual upgrade. Finish any active timer. Quit the app and install a current release under the same computer account. Run Windows Setup in place or replace the Mac app in Applications. Reopen Fieldbook and check Progress.

**Standard desktop releases from 0.4.0 onward** check GitHub shortly after startup and every six hours while open. Check on demand at the bottom of Study or through **Help → Check for updates**. On Windows, **Alt** reveals the menu. The release prompt appears on Study, away from lessons and questions.

- **What’s new** shows signed release notes and the size of the correct download for your installed app.
- **Later** keeps your study session open. Use the manual check to bring the offer back, or reopen the app.
- **Update and restart** downloads the package, verifies it, saves an automatic backup and reopens Fieldbook. Leave it open while it prepares the replacement. You can cancel during the download. Finish an active timer first, even if you used Save & exit. No manual export is required.

### Other installations

A standard Mac ZIP contains **MLS Fieldbook.app** with the updater enabled. **MLS Fieldbook Portable** uses a separate profile and needs manual replacement. The local preview (`--local`) uses the standard profile but has no update checks. Quit all copies and open the standard installation for future updates. A local study library stays on the computer. On a new computer install a compatible library before restoring progress that uses its questions.

## Keep your progress or start fresh

- If an older version shows an empty profile and blocks its own updater, quit it. Install the new standard release over the old copy using the same computer account. Leave the application data folder in place.
- **Reconnect your study library** means Fieldbook recognized your saved progress but could not open every local question. Try again after restoring access, or choose **Import library** and select your matching .mlsbooks file. The app checks that your saved questions are available before accepting the replacement. An active exam keeps its original deadline.
- To discard progress, choose **Progress → Manage data → Start fresh** or **Start fresh** on the recovery screen. Confirm **Reset progress**. This clears answers, unfinished sessions, notes, saved cases, drills, reading history and study settings for this profile. It keeps the study library and existing backups. There is no export step.
- **Cancel** leaves everything in place. A reset has no undo button. You can still restore a compatible earlier backup if you have one.

## Recovering progress

The app keeps one profile per OS account. Replacing the application under the same account normally leaves the profile in place. Backups include your answers and notes. They stay on this device unless you move them.

1. Use **Progress → Open update backups** to see the snapshots saved before in-app installs. The directory appears after the first backup. The filename includes the old version and a UTC timestamp.
2. If you have new work to keep, select **Export progress** first.
3. Use **Restore backup**, select a matching JSON file, review the answer count and confirm. Restoring replaces the current profile.

On macOS, the default backup folder is `~/Library/Application Support/MLS Fieldbook/Update backups`. On Windows it is `%APPDATA%\MLS Fieldbook\Update backups`. Keep copies private. Export is optional. Use it to move progress to another computer.

| Problem | What to try |
| --- | --- |
| No offer appears | Check your connection and use **Check for updates**. A release needs a higher version and valid signature. Local source builds use the source setup process. |
| A timer is running | Resume and finish the timed session. Its clock keeps running outside practice. |
| A download or verification fails | Check free disk space and the connection. Retry from Help. If a failure continues, check the official [release page](https://github.com/keagan-n/mls-fieldbook/releases/latest). |
| Fieldbook cannot replace itself | Keep the original app name. Use a writable Applications folder on Mac, such as Applications in your home folder. On Windows, use the per-user Setup installer. |
| Fieldbook reports a save or backup problem | Check disk space and close other copies of Fieldbook. Reopen the app. Use Start fresh only if you want to discard this profile. In-app installation stops when it cannot verify the backup. |
| The app didn’t reopen | Open it from Applications or Start. Check the version at the bottom of Study. If needed, reinstall from the release page and restore a saved backup. |

## Publishing a release

A Git push changes source code. Installed apps receive a new offer when a higher stable version becomes the latest GitHub Release with the complete signed file set. Use an authorized maintainer checkout on a Mac with both build targets available.

1. Use a higher three-part numeric version. Update the root and desktop package manifests and both lockfiles. Update [release-notes.json](../desktop/release-notes.json) with that version and one to five short, plain-language notes. Keep existing case and lesson IDs stable, and test any profile migration with backups from the prior release.
2. Run the [build, packaging and upgrade checks](../desktop/README.md). Rebuild all three packages from the same revision. Verify each packaged app before creating the archives. Keep private material, keys and learner data out of the release.
3. Commit and push the tested revision. From the repository root on the signing machine, run the following commands.

```sh
npm --prefix desktop run sign-release
npm --prefix desktop run verify-release
(cd release && shasum -a 256 -c SHA256SUMS.txt)
```

4. Create a draft on [GitHub Releases](https://github.com/keagan-n/mls-fieldbook/releases) targeting the exact tested commit. Use a tag consisting of `v` plus the version, for example `v0.4.0`. Attach the five files below, without renaming them. Include plain installation instructions, limitations and what's new.
5. Compare the uploaded digests with the verified local files. Publish the complete draft as the **latest** stable release. Run `npm --prefix desktop run verify-published` to check all three [download links](../README.md#download-and-install) and installer digests without signing in. It downloads one package at a time to a temporary folder and removes it after verification. Run the [live upgrade check](../desktop/README.md#end-to-end-update-check) against the published package. Distribute corrections as a higher version.

| Release asset | Purpose |
| --- | --- |
| `MLS-Fieldbook-Mac-Apple-Silicon.zip` | Mac arm64 app |
| `MLS-Fieldbook-Mac-Intel.zip` | Mac x64 app |
| `MLS-Fieldbook-Windows-x64-Setup.exe` | Windows x64 per-user installer |
| `fieldbook-update.json` | Signed version, notes, filenames, sizes and SHA-256 digests |
| `SHA256SUMS.txt` | Checksums for all four files |

### Key custody

The signing machine uses `~/.config/mls-fieldbook/release-signing.pem` with owner-only access. Keep a secure, encrypted backup separate from this computer. Never put the private key in source control, release assets, issue reports, chat or the app. Anyone with the public verification key can run the verification step. The signing step needs the private key.

Already installed copies trust [public.pem](../desktop/updates/public.pem). Keep that trust stable across releases. Changing the public key in a source checkout cannot update older installations. If the private key is lost or compromised, stop publishing with it and arrange a separately verified manual reinstall with a new trust key. Provisioning a new project key is separate from normal release work.

### What the client verifies

The main process requests the [latest signed manifest](https://github.com/keagan-n/mls-fieldbook/releases/latest/download/fieldbook-update.json) without GitHub credentials or learner data. It validates an Ed25519 signature over the exact payload, the product, stable version, filenames and size limits. It selects a fixed URL for its platform and version, follows only bounded HTTPS redirects to approved GitHub hosts, then checks the streamed byte count and SHA-256 digest. The renderer cannot supply a URL, path or command.

On Mac, the updater checks the extracted bundle identity, version, executable and code signature. A local helper waits for quit, swaps complete bundles and retains the previous copy until the replacement displays the study UI. If the launch command fails, the helper attempts to restore the original. On Windows, the existing per-user installer waits for the application, extracts to a staging directory, switches the app directory, and relaunches. It attempts to roll back a failed switch or failed process creation. Neither path requests administrator privileges.

Release authentication is separate from [Apple signing and notarization](https://support.apple.com/en-us/102445) and [Windows download reputation](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation). See [GitHub's latest-release links](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases), [Electron’s updater requirements](https://www.electronjs.org/docs/latest/api/auto-updater) and [Electron’s security guidance](https://www.electronjs.org/docs/latest/tutorial/security).
