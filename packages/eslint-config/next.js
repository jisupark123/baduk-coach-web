import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import eslintConfigPrettier from 'eslint-config-prettier';
import betterTailwindcss from 'eslint-plugin-better-tailwindcss';
import importPlugin from 'eslint-plugin-import';
import eslintPluginPrettier from 'eslint-plugin-prettier';
import reactPlugin from 'eslint-plugin-react';

import { baseRules, JS_TS_FILES, NO_RELATIVE_IMPORTS, REACT_DEFAULT_IMPORT } from './base.js';

export { JS_TS_FILES, NO_RELATIVE_IMPORTS, REACT_DEFAULT_IMPORT } from './base.js';

/**
 * Next.js 웹 프리셋 (Core Web Vitals + TypeScript + 공통 규칙 + React · Tailwind CSS 규칙).
 *
 * Tailwind CSS 진입점(`settings['better-tailwindcss'].entryPoint`)과 사용자 정의 클래스 허용 목록은 프로젝트마다 달라
 * 소비 프로젝트가 정한다.
 *
 * @type {import('eslint').Linter.Config[]}
 */
const nextConfig = [
  // 1. Next.js 기본 설정 (Core Web Vitals + TypeScript)
  ...nextVitals,
  ...nextTs,

  // 2. 사용자 정의 설정
  {
    files: JS_TS_FILES,
    plugins: {
      react: reactPlugin,
      import: importPlugin,
      prettier: eslintPluginPrettier,
      'better-tailwindcss': betterTailwindcss,
    },
    settings: {
      // React 버전 자동 감지는 Next.js 설정에 포함되어 있을 수 있으나 명시
      react: {
        version: 'detect',
      },
    },
    rules: {
      ...baseRules,

      // =================================================================
      // React 규칙
      // =================================================================
      // Next.js에서는 React Import가 불필요하므로 관련 규칙 off
      'react/react-in-jsx-scope': 'off',
      'react/jsx-uses-react': 'off',

      'react/jsx-key': 'error', // iterator 렌더링 시 key prop 필수
      'react/jsx-no-duplicate-props': 'error', // JSX에서 중복된 props 사용 금지
      'react/jsx-no-undef': 'error', // JSX에서 정의되지 않은 변수 사용 금지
      'react/no-children-prop': 'error', // children을 prop으로 직접 넘기는 것 금지
      'react/no-danger': 'error', // dangerouslySetInnerHTML 사용 금지 (XSS 위험)
      'react/no-deprecated': 'error', // deprecated API 사용 금지
      'react/self-closing-comp': 'error', // 자식 없는 컴포넌트는 self-closing 쓰도록 강제
      'react/jsx-curly-brace-presence': 'error', // 불필요한 중괄호 사용 금지

      // =================================================================
      // Import 규칙
      // =================================================================
      'no-restricted-imports': [
        'error',
        {
          paths: [REACT_DEFAULT_IMPORT],
          patterns: NO_RELATIVE_IMPORTS, // 상대 경로 import 금지 (alias 사용 권장)
        },
      ],

      // =================================================================
      // Tailwind CSS 규칙
      // =================================================================
      ...betterTailwindcss.configs.correctness.rules,
    },
  },

  // 3. Prettier 설정 (다른 Config와 충돌하는 규칙 비활성화)
  // 가장 마지막에 위치해야 함
  eslintConfigPrettier,
];

export default nextConfig;
