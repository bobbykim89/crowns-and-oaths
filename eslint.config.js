import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'

const inputMessage =
  'src/input must stay plain TypeScript: no rendering, UI or Electron (see the Phase 1 spec)'

const simMessage =
  'src/sim must not depend on rendering, UI, input or Electron (see docs/design/18-tech-workflow.md)'

export default defineConfig(
  {
    ignores: ['out/', 'dist/', 'node_modules/', 'test-results/', 'playwright-report/', 'docs/'],
  },
  js.configs.recommended,
  // Not the type-checked presets: those need every linted file in a tsconfig, which breaks
  // linting fixture paths in tests/lint.
  tseslint.configs.recommended,
  {
    files: ['src/sim/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/render',
                '**/render/**',
                '**/ui',
                '**/ui/**',
                '**/input',
                '**/input/**',
                '**/app',
                '**/app/**',
                'electron',
                'electron/*',
                'pixi.js',
                '@pixi/*',
                'react',
                'react/*',
                'react-dom',
                'react-dom/*',
              ],
              message: simMessage,
            },
          ],
        },
      ],
      // no-restricted-imports doesn't see import() expressions or import('x') types, and an
      // import('electron') type would also pull Node's types into the sim program. Sim code has no
      // reason to load modules dynamically, so both are banned outright.
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression', message: simMessage },
        { selector: 'TSImportType', message: simMessage },
      ],
      'no-restricted-globals': [
        'error',
        ...[
          'window',
          'document',
          'navigator',
          'localStorage',
          'sessionStorage',
          'requestAnimationFrame',
        ].map((name) => ({ name, message: simMessage })),
      ],
      // Game rules roll the seeded dice, so a game replays exactly.
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Game rules use the seeded dice in src/sim/dice.ts',
        },
      ],
    },
  },
  {
    files: ['src/input/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/render',
                '**/render/**',
                '**/ui',
                '**/ui/**',
                '**/app',
                '**/app/**',
                'electron',
                'electron/*',
                'pixi.js',
                '@pixi/*',
                'react',
                'react/*',
                'react-dom',
                'react-dom/*',
              ],
              message: inputMessage,
            },
          ],
        },
      ],
    },
  },
)
