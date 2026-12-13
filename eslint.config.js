import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['dist', '.smoke', '.impeccable', '.playwright-mcp', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Reglas clásicas de hooks. Las del React Compiler (refs, set-state-in-
      // effect, purity…) quedan como adopción futura: exigen refactorizar
      // patrones que hoy funcionan y se revisarán en una tarea dedicada.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // TypeScript ya resuelve los globales: no-undef sólo genera falsos positivos.
      'no-undef': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    // Los scripts de desarrollo son CLIs: imprimir por stdout es su salida.
    files: ['scripts/**/*.{ts,tsx}'],
    rules: { 'no-console': 'off' },
  },
);
