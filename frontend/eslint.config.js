import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Architecture boundaries (see ARCHITECTURE.md §3). src/app is the composition root.
const forbid = (layers, message) => ({
  patterns: layers.map((layer) => ({
    group: [`@/${layer}`, `@/${layer}/**`, `../**/${layer}`, `../**/${layer}/**`],
    message,
  })),
})

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'src/platform/api/schema.gen.ts'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['src/platform/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        forbid(['modules', 'features', 'app'], 'Platform must not import modules, features or the app root.'),
      ],
    },
  },
  {
    files: ['src/modules/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        forbid(['features', 'app'], 'Modules must not import app features or the app root.'),
      ],
    },
  },
  {
    files: ['src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', forbid(['app'], 'Features must not import the app root.')],
    },
  },
)
