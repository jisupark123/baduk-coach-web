import nodeConfig from '@baduk-coach/eslint-config/node';
import { defineConfig, globalIgnores } from 'eslint/config';

/**
 * 계약 패키지 검사. 공통 Node 프리셋을 쓰되, 파일 사이 import 는 상대 경로를 허용한다 — 소비 프로젝트(서버·웹)마다
 * 경로 별칭(`@/*`)이 가리키는 곳이 달라 이 패키지 안에서는 별칭을 쓸 수 없다(README).
 * 플랫폼 전역(DOM·Node)을 쓰지 않는 것은 tsconfig(library.json 의 `lib`·`types`)가 막는다.
 */
export default defineConfig(globalIgnores(['node_modules']), nodeConfig, {
  files: ['src/**/*.ts'],
  rules: { 'no-restricted-imports': 'off' },
});
