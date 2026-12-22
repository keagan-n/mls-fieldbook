# MLS Fieldbook

Read [architecture](docs/architecture.md) before changing boundaries. See
[PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md) for workflow and UI intent.

## Where to work

- Use app/features for screens, app/shell for navigation and persistence effects,
  app/components for shared controls, and app/platform for browser and preload access.
- Keep study decisions and transitions pure in app/core. Pass timestamps into
  transitions. Preserve absolute deadlines across sleep, exit, restore and review.
- Keep version-1 profiles readable. Preserve original option indices, lesson,
  drill and case IDs, the desktop origin and profile key. Test a migration before
  changing stored semantics. Protect unreadable data from automatic writes.
- Follow [content review](docs/content.md) for authored JSON. Keep practice,
  delayed checks and both exam pools separate. Preserve the clinical review notice.
  Keep private sources, keys, learner files and patient data outside this project.
- Keep Electron sandboxing, main-frame checks, named preload operations, explicit
  staging lists and independent archive verification. Use local packages for
  development. Signing and publication are maintainer operations.

## Checks

Use Node 24 and Python 3.13 by default. Run npm ci from the root.
Use npm run dev for the renderer. Run npm run content before standalone
Vitest runs and python3 -m tools.catalog after content changes.
Keep app/generated.json, dist and release out of commits.

Reproduce defects with a failing test first where feasible. Run npm run check
and the applicable [UI, Python and native checks](docs/testing.md).
Report the observed behavior, commands, failures and untested platforms.
