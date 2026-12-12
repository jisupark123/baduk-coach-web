import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import importPlugin from 'eslint-plugin-import';
import eslintPluginPrettier from 'eslint-plugin-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

import { baseRules } from './base.js';

export { NO_RELATIVE_IMPORTS } from './base.js';

/** 공통 규칙이 걸리는 파일(Node 프로젝트의 TypeScript 소스) */
export const TS_FILES = ['**/*.{ts,mts,cts}'];

/**
 * Node 프리셋 (서버, 레포 루트의 개발 스크립트).
 *
 * - 모든 JS/TS 파일: ESLint·typescript-eslint 권장 규칙 + Node 전역.
 * - TypeScript 소스(TS_FILES): 공통 규칙(base.js)까지 건다. 개발 스크립트(`*.mjs`)는 같은 폴더의 모듈을 상대 경로로
 *   가져오고 alias 가 없으므로 공통 규칙을 걸지 않는다.
 *
 * @type {import('eslint').Linter.Config[]}
 */
const nodeConfig = [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: TS_FILES,
    plugins: {
      prettier: eslintPluginPrettier,
      import: importPlugin,
    },
    rules: baseRules,
  },
  eslintConfigPrettier, // prettier와 충돌하는 eslint 규칙을 off (따라서 맨 마지막에 위치)
];

export default nodeConfig;
