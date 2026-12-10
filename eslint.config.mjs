import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // These build programs run directly in Node's CommonJS loader.
    files: ['src/lib/koaptix/build/*.cjs'],
    rules: {
      '@typescript-eslint/no-require-imports': ['error', {
        allow: ['^node:', '^typescript$', '^\\./[a-z0-9-]+\\.cjs$'],
      }],
    },
  },
  {
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/globals': 'warn',
    },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'docs/**',
    'outputs/**',
    'scripts/**',
    'scripts/__pycache__/**',
  ]),
])

export default eslintConfig
