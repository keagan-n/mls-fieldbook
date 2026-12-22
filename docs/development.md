# Development

Use Node 24 and Python 3.13 for the same versions as CI. The supported
alternatives and Windows Python command setup are in [setup](setup.md).
Run these commands from the repository root with python3 on PATH.

```sh
npm ci
npm run check
npm run dev
```

The preview runs on loopback. It uses its own browser storage. Work with
synthetic profiles. Keep sensitive material outside the checkout, including
the Vite public directory. Client environment variables can appear in bundles.

## Everyday edits

- Run `npm run content` before focused Vitest tests. After authored content
  changes, also run `python3 -m tools.catalog` and review the generated index.
- Use `npm run format:check` to inspect formatting and `npm run format` to
  apply it to code. Check the diff for unrelated changes.
- Use `npm run lint` for import boundaries, React hooks and promise handling.
  Use `npm run typecheck` for TypeScript.
- The renderer uses a relative Vite base and local fonts. Retain the flat
  asset paths supported by Electron when changing build output.
- Use `npm --prefix desktop ci --ignore-scripts` before native tests. Packager
  downloads the pinned runtime. Use the [local packaging procedure](../desktop/README.md)
  with `--local` for development. A package run replaces its target directory.

See [testing](testing.md) for browser dependencies and native verification.
