# Local study library

Before an encrypted import, the standard app uses a configured, **unencrypted** `Study Library` if available. Without a selected study bank, it uses the public question set. The app does not unlock, migrate or delete the older encrypted
`Private Library`. Public-only startup requires no library password or Keychain operation. OS download, permissions and signing warnings are separate. Anyone
who can read these local files can recover the books, cases and images.
Use a private OS account and protected storage. File checksums detect damage
but do not protect confidentiality or identify the publisher.

The normal edition keeps its existing profile, progress key and update path.
The optional portable edition uses its own profile under `MLS Fieldbook Portable`
in the Mac application support folder or Windows LocalAppData. It has no
in-app updater. Replace the extracted application to update it. Both editions
store their data outside the application. Moving a ZIP does not move progress
or books. The browser preview uses bundled content only.

Keep private sources, derived packs, indexes, profiles and backups outside
this checkout, release directories, synced folders and update feeds. Provision
each device from material authorized for that user. Neither a local import nor
compression grants permission to redistribute any of it.

## What the learner can open

Import and export operate on the complete authorized archive. The study count
is smaller. A matching question must have the reviewed stem, key, choices,
explanation, subject assignment, role and ordered prompt figures. The renderer
checks required image bytes before use. Import accepts additional historical
records for recovery without making them available for study. The previous
section links, automatic feedback images and full exam forms stay disabled.
Each question is checked independently. The former 54 private form questions now join ordinary study. In app 0.6.3 the full 0.6.2 library can open 973 questions. Three previously held items passed an additional source comparison without any edits. A full 0.6.3 archive adds 37 more records, for 1,010 practice questions and 68 lessons. These counts replace the 51 public questions. Public readings remain, with their recall exercises hidden. Previous exam sessions keep their original IDs and deadlines.

The expanded collection has 45 illustrated questions and 138 lesson illustrations. The app verifies 116 existing crops by their exact bytes. A matching PDF can supply the same region or an additional 22 illustrations. The learner never needs to open a source PDF. The Progress count of 59 library lessons excludes the nine included readings. Resetting progress never changes the selected library. A full replacement is verified separately before the app switches its selected snapshot. Leave room for both during import.

See [review rules](content.md). A content hold does not erase or redact the
private archive, even on export.

### Moving from 0.6.2 to 0.6.3

Install the standard app first under the same OS account. Existing full libraries gain the new ASCP topic links immediately. Import the expanded archive separately for the extra questions and figures. The transfer checks all currently eligible questions, including unanswered ones, against the proposed matches and image fingerprints. The app checks the staged files again before switching. On cancellation the previous library stays selected. After restarting, check **Progress → Study library**. A matching full archive shows 2,375 stored records, 1,010 available for practice and 45 image questions. A progress reset or export is unnecessary.

## Import and export in the standard app

The standard Mac ZIP and Windows installer support encrypted libraries. There is no library included in the public download. The portable edition uses only the separately configured local study files.

1. On the source computer open **Progress → Export library**. A configured question bank is required. Choose and confirm a unique password with 12 to 512 characters. Keep it somewhere secure. It cannot be reset.
2. Leave **Include all PDFs** unchecked to export the bank and its images alone. Only select it if every included document can be transferred. On a machine with an unencrypted bank and an older encrypted archive this option also includes the older archive’s PDFs. The OS may request authorization. Give the export a new filename ending in `.mlsbooks`. Existing files are never overwritten.
3. On the receiving computer finish any timed work, open **Progress → Import library**, enter the password and select the file. Compare the counts before choosing **Use library and reload**. Cancel to leave your selection unchanged. Restore learner progress separately if moving your own account.
4. Later launches read the encrypted selection using the current OS account. The transfer password is not saved. OS authorization can appear after a signing change or account change. Keep the original backup and password in separate protected locations.

Exporting does not encrypt or remove existing plaintext files. A new import leaves earlier snapshots in place for recovery. Allow room for a complete additional copy, including optional books. This is a local storage feature, not a licensing system. Use only trusted files and materials you can lawfully transfer.

## How the transfer works

| Stage | What the app does |
| --- | --- |
| Prepare | The desktop process selects the question bank and its referenced WebPs. Original books require explicit selection. No notes or learner profile are read. |
| Store | The archive writer uses independent 1 MiB blocks. It keeps a Brotli result only when it saves at least 1%. Images already stored as WebP keep their original bytes. AES-256-GCM authenticates each block and binds it to its position and document. |
| Transfer | A fresh salt and scrypt derive a password key for the authenticated archive index. The native file dialog keeps paths in the desktop process. |
| Restore | A new snapshot must pass integrity checks, file-reference validation, curriculum checks and an explicit confirmation before an atomic file replacement selects it. A missing existing case ID or changed lesson or exam mapping blocks a normal replacement. |
| Reopen | Electron safeStorage wraps a local key for the OS account. The standard app reads matching figures on demand. A separately managed unencrypted store and the older encrypted collection are left in place. |

Run `node --test tests/privateBooks.cjs` for synthetic round trips, corrupt file checks, cancellation, selective export and simulated account changes. The test double for OS storage checks behavior without accessing a personal keychain. Run `PW_TEST=library_transfer python3 tests/desktop_preview.py` after building for dialog tests with a simulated desktop bridge. The [implementation](../desktop/transfer.cjs), [archive format](../desktop/privateBooks.cjs) and [image mappings](../desktop/studyBase.cjs) are included for inspection.

## One-time setup for maintainers

Quit the target edition. Prepare a private folder containing `bank.json`,
the referenced WebPs and a `books` subfolder with the user's own PDFs. Use
the executable in that edition. The launcher takes an absolute folder path,
prints counts and exits. Study screens need no file picker or PDF viewer.

On macOS

```sh
app="/Applications/MLS Fieldbook.app/Contents/MacOS/MLS Fieldbook"
"$app" --provision-study-library="/absolute/path/to/authorized-material"
"$app" --verify-study-library
"$app" --verify-study-books
```

In Windows PowerShell, using the actual local path of the executable

```powershell
$app = 'C:\Apps\MLS Fieldbook\MLS Fieldbook.exe'
& $app '--provision-study-library=C:\LocalStudy\Authorized'
& $app --verify-study-library
& $app --verify-study-books
```

- For just a prepared bank and its images, use
  `--import-study-library=/absolute/path/to/pack`. The bank must be compatible
  with the current curriculum. The app reads UTF-8 version 1 JSON up to
  64 MiB with 1–15,000 cases and up to 32,000 referenced WebPs, each at
  most 16 MiB and named with 32 lowercase hex digits plus `.webp`.
  The bank and images are replaced together after validation. Preserve case
  IDs used by saved sessions. An unreadable profile must remain protected.
- For just the books, use `--import-study-books=/absolute/path/to/books`.
  This walks the supplied folder, adds PDFs up to 300 MB each, and skips
  identical copies. Each book is verified before installation. If a later
  book or the bank fails, completed books remain available and the previous
  bank stays in place. Correct the inputs and run the command again.
  Books alone do not generate questions. A compatible bank must be present
  for the renderer to accept additional local figures.
- `--verify-study-library` checks bank and image bytes, references and
  structure. `--verify-study-books` checks all installed volumes against
  their SHA-256 fingerprints. Neither verifies the completeness of the
  provided collection, clinical accuracy or edition suitability.
- Local files use owner-only permissions on POSIX and inherit the Windows
  user directory's protections. Brotli quality 6 is used for a bank or book
  when it saves more than one percent. Existing WebPs stay byte-for-byte
  intact. Verification and rendering decompress one book at a time.

Progress exports, updater backups and app packages exclude both libraries.
Retain source files and the compatible bank securely so the same materials can
be provisioned on a new device before restoring progress. Do not send the
local profile or its contents to other users.

## How a later update adds a figure

Public app updates can add authored lessons and questions and revised
`desktop/studyLinks.json` mappings. An entry contains an exact PDF SHA-256,
a one-based page, an upper-left rectangle in displayed PDF points, a label,
and a lesson ID with zero-based section. For a local case use a case ID
(`caseId`) and `role` set to `images` or `reviewImages` instead. Question
images always use the neutral caption “Case figure”. Review the region,
placement and clinical context before publishing a mapping. Do not include
textbook text, images, document paths or learner records in a release.

Only a matching installed volume activates a link. Missing editions do not
substitute other printings. The trusted study frame receives only a JSON bank
and WebPs by opaque ID. Loading the bank reads the volume names. When a
linked figure is requested, the app checks that book's digest, renders the
mapped region in a separate sandbox with no learner profile or preload, and
caches a few WebPs in memory. There is no document route in the study window.
A new edition or a change to private question text still needs separate local
provisioning. Updates never download private source files.

For maintainers, this optional preparation command creates a private location
index in an existing empty directory outside this project. Use Node 24 after
the root install.

```sh
node desktop/indexBase.mjs /absolute/path/to/books /absolute/path/to/empty-private-index
```

The input can also be an authorized local JSON inventory of objects with
`path` fields. Each output file holds a digest, page dimensions, text-layer
availability, candidate image rectangles and numbered text anchors. These
are search aids. They include repeated objects and ordinary numbered lists.
Scans, vector diagrams and split text may need manual review or OCR. No OCR
or automatic question extraction runs on the learner device.

## Existing encrypted mode

For the legacy store on standard builds, launch explicitly with `--encrypted-library` to
use the older OS-backed library for that session. This can prompt for OS
authorization. The commands below also opt into that encrypted store. They
do not provision the prompt-free library. The portable edition omits the encrypted
implementation entirely.

Quit the desktop app first. Run the installed executable directly. On macOS,
use the executable inside the app bundle, for example

```sh
app="/Applications/MLS Fieldbook.app/Contents/MacOS/MLS Fieldbook"
"$app" --import-private-originals="/absolute/path/to/authorized-books"
"$app" --import-private-library="/absolute/path/to/prepared-study-pack"
"$app" --verify-private-library
```

Use the same switches on the Windows executable. Each operation takes a single
absolute path, except verification which needs no path. The commands run without
opening the study window. They print aggregate counts and exit with a nonzero
code on failure. Reopen with `--encrypted-library` to study from this store.

- The originals command walks the supplied directory and stores complete PDFs
  of up to 300 MB each. It skips byte-identical copies. It does not generate
  questions or display a PDF viewer.
- The study pack contains UTF-8 `bank.json` (up to 64 MiB) and WebP files named
  with 32 lowercase hexadecimal characters plus `.webp` (16 MiB each, up to
  32,000 images). Each question, explanation and lesson image reference must
  resolve. The bank must match the renderer schema and edition mappings.
  Validate its curriculum against the target build before importing. This
  command replaces the private study bank and images together, retaining
  original PDFs. Preserve all active case IDs when preparing a replacement.
- Verification authenticates and decompresses every block, checks whole-file
  SHA-256 digests and checks image references. It does not evaluate clinical
  accuracy, copyright or whether every source page has a study item.
- The two sources are independent. Learners see only integrated study content.
  The renderer cannot enumerate, export, open or request original documents.

### Encrypted backups and recovery

Progress export, the updater's automatic backup and application releases do
not include library data. Export progress and the library separately before
changing computers or OS accounts. An application update normally keeps both
stores. To make a portable backup, use a new, private destination. To restore,
use a clean library or one with no conflicting bank or images. Identical entries
are skipped and a conflicting restore is rejected. A passphrase of 12–512
characters must arrive on standard input through a pipe. Use a long, unique
passphrase and store it separately. There is no password reset.

Example for macOS zsh, with a trusted local backup path

```sh
read -rs 'secret?Library backup passphrase: '
printf '%s' "$secret" | "$app" --backup-private-library="/absolute/path/to/library.mlsbooks"
unset secret
```

On the destination machine

```sh
read -rs 'secret?Library backup passphrase: '
printf '%s' "$secret" | "$app" --restore-private-library="/absolute/path/to/library.mlsbooks"
unset secret
"$app" --verify-private-library
```

The `Private Library` folder lives under Electron's per-user application data
directory. One opaque file per object holds independently authenticated 1 MiB
blocks. Brotli quality 6 is used when it saves at least one percent. WebP bytes
are retained unchanged. AES-256-GCM protects blocks and the catalog. The OS
key store protects the catalog key via Electron safeStorage. Neither copying
that folder to another user nor copying the app transports the key. The encrypted backup
format uses a fresh salt and scrypt to protect the index, including the object
keys. Keep the original files until a restore is verified. Local encryption
does not protect data already displayed by an unlocked account.
