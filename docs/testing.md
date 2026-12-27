# Test matrix

From a clean checkout, install dependencies as described in [development](development.md).
Run `npm run check` for formatting, lint, Python unittest, Node updater tests,
Vitest, strict TypeScript and the production build. Use a disposable profile
for all manual checks and screenshots.

| Change | Additional checks |
| --- | --- |
| Profile or session | Run study, recovery and timed scenarios. Confirm saved choice order, exact deadline and one history entry per committed answer. |
| Lessons or content | Rebuild the lesson catalog, compare pool counts and run curriculum and lessons scenarios. Preserve saved IDs and original answer semantics. |
| UI or CSS | Run all browser scenarios. Review keyboard focus, zoom, 760px layout and narrow-window screenshots. |
| IPC or packaging | Run the fixture, smoke and archive checks below. Verify the release-specific updater separately. |
| Release | Test a disposable upgrade on each supported host, including cancellation, offline startup, backup restore and interrupted install. |

## Browser and Python tooling

Use an activated Python virtual environment. CI pins the same development tools.

```sh
python3 -m pip install ruff==0.17.8 playwright==1.66.1
ruff check tools tests desktop
ruff format --check tools tests desktop
python3 -m playwright install chromium
npm run build
python3 tests/desktop_preview.py
```

Set `PW_CHANNEL=chrome` to use installed Chrome. For a subset, set
`PW_TEST` to space-separated scenario names such as `study recovery reset_progress waiting timed credentials`.
Other names are reading, topics, lessons, lesson_exit, retired, all_cases, library_transfer, bank_switch, drills, curriculum and
updates. The preview serves dist on loopback and reports unexpected requests
and page errors. Screenshots go to ignored tests/output. Browser update
scenarios simulate the bridge. Native tests exercise the packaged application.

The `bank_switch` scenario checks that locked or unreadable banks cannot expose public questions or regrade saved sessions. The `credentials` scenario checks selection, exam weights and saved dates. The `timed` scenario checks flags, review and expiry. The `all_cases` scenario exercises all 51 included questions. Synthetic fixtures verify historical form recovery, independent item eligibility, missing images, changed bytes and unexpected answer choices.
Verify against a matching bank only in an authorized isolated profile.

## Desktop

```sh
npm --prefix desktop ci --ignore-scripts
npm --prefix desktop test
npm --prefix desktop run smoke
npm --prefix desktop run package -- --local
node desktop/verify.mjs --local
```

For local signed update simulations, platform requirements and Windows upgrade
checks, follow the [desktop guide](../desktop/README.md). Record the commit,
test host, commands, failures, skipped checks and artifact hashes for releases.
Keep credentials and real learner exports out of test logs.
