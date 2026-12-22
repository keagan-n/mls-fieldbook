import { defineConfig } from 'vitest/config'

// Keep local working files out of the development server. Desktop packages
// contain only the static build and never run this server.
export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    fs: {
      strict: true,
      deny: [
        '**/.env',
        '**/.env.*',
        '**/*.{crt,pem,key,bundle,pfx,p12}',
        '**/progress/**',
        '**/MLS-Fieldbook-{progress,backup}*.json',
        '**/.venv/**',
        '**/.git/**',
        '**/.local-archive/**',
        '**/.fieldbook-tools/**',
        '**/research/**',
        '**/mockups/**',
        '**/release/**',
        '**/tests/output/**',
      ],
    },
  },
  build: {
    // The offline library is embedded intentionally and is budgeted in tests.
    chunkSizeWarningLimit: 4000,
    modulePreload: false,
  },
  test: { include: ['tests/**/*.test.ts'], maxWorkers: 1 },
})
