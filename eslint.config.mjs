import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

export default tseslint.config(
  // Игнорируемые файлы и каталоги
  {
    ignores: ['dist/**', 'node_modules/**', '.yarn/**']
  },

  // Базовые правила JS и рекомендуемые строгие правила TS
  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Правила оформления и кастомные ограничения под бэкенд
  {
    rules: {
      'no-console': 'off', // Для бэкенда логгирование через console допустимо
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }
      ],
      '@typescript-eslint/no-explicit-any': 'warn'
    }
  },

  // Отключает правила ESLint, которые конфликтуют с форматированием Prettier
  prettierConfig
);
