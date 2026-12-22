import { builtinModules } from 'node:module'
import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import hooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import ts from 'typescript-eslint'

const nativeModules = { paths: [...builtinModules, 'electron'], patterns: ['node:*', 'electron/*'] }

export default defineConfig(
  globalIgnores(['tests/output/**', 'dist/**', 'release/**']),
  {
    files: ['desktop/**/*.{cjs,mjs}', 'tests/**/*.cjs', 'eslint.config.mjs'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    // The packaging tests append these scripts to main.cjs.
    files: ['desktop/fixture.cjs', 'desktop/smoke.cjs', 'desktop/update-fixture.cjs'],
    languageOptions: {
      globals: { app: 'readonly', join: 'readonly', Menu: 'readonly', readFile: 'readonly' },
    },
  },
  {
    files: ['desktop/preload.cjs'],
    languageOptions: { globals: { window: 'readonly' } },
  },
  {
    // The signed feed deliberately rejects ASCII control characters in notes.
    files: ['desktop/updates/feed.cjs'],
    rules: { 'no-control-regex': 'off' },
  },
  {
    files: ['app/**/*.{ts,tsx}', 'tests/**/*.ts', 'vite.config.ts'],
    extends: [js.configs.recommended, ts.configs.recommended],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
    },
  },
  {
    files: ['app/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': hooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-restricted-imports': ['error', nativeModules],
    },
  },
  {
    files: ['app/core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [...nativeModules.paths, 'react', 'react-dom'],
          patterns: [
            ...nativeModules.patterns,
            'react/*',
            'react-dom/*',
            '**/features/**',
            '**/components/**',
            '**/shell/**',
            '**/platform/**',
          ],
        },
      ],
    },
  },
)
