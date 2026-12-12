import { fileURLToPath } from 'node:url';

import nextConfig, { JS_TS_FILES } from '@baduk-coach/eslint-config/next';
import { defineConfig } from 'eslint/config';

const eslintConfig = defineConfig([
  // 1. 공통 Next.js 프리셋 (Core Web Vitals + TypeScript + 공통 규칙 + React · Tailwind CSS 규칙, packages/eslint-config)
  ...nextConfig,

  // 2. 웹 고유 설정 — Tailwind CSS
  {
    files: JS_TS_FILES,
    settings: {
      'better-tailwindcss': {
        // Tailwind CSS 진입점 설정
        // 이 설정 파일 기준 절대 경로 — 실행 위치(cwd)가 이 폴더가 아니어도(에디터·lint-staged 등) 같은 파일을 가리킨다
        entryPoint: fileURLToPath(new URL('./src/styles/globals.css', import.meta.url)), // Next.js 프로젝트 구조에 맞게 수정 (기존: ./src/styles/index.css)
      },
    },
    rules: {
      'better-tailwindcss/no-unknown-classes': [
        'error',
        {
          ignore: ['dark'], // 사용자 정의 클래스 허용
        },
      ],
    },
  },

  // Playwright e2e — `@/*` alias 는 src 만 가리키므로 e2e 안의 부품·레포 루트의 scripts/dev 는 상대 경로로 가져온다.
  // fixture 의 `use` 인자는 React 훅이 아니다(rules-of-hooks 오탐)
  {
    files: ['e2e/**/*.ts', 'playwright.config.ts'],
    rules: {
      'no-restricted-imports': 'off',
      'react-hooks/rules-of-hooks': 'off',
    },
  },

  // 3. 무시할 파일 설정
  // e2e/.results: Playwright 실행 결과(gitignore). HTML 리포트가 trace 뷰어 번들(JS)을 담고 있어 검사하면 lint 가 한참 멈춘다
  {
    ignores: ['.next/**', 'out/**', 'build/**', 'next-env.d.ts', 'dist', 'node_modules', 'e2e/.results/**'],
  },
]);

export default eslintConfig;
