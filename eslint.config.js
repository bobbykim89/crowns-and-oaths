import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'

const simMessage =
  'src/sim must not depend on rendering, UI, input or Electron (see docs/18-tech-workflow.md)'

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
    },
  },
)
