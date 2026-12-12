/**
 * 모든 프로젝트 공통 규칙. 프리셋(next / node)이 이 값을 펼쳐 쓴다.
 *
 * 프리셋의 마지막 원소는 Prettier 와 충돌하는 규칙을 끄는 `eslint-config-prettier`이므로, 소비 프로젝트가 뒤에 덧붙이는
 * 블록에서 포맷 관련 규칙을 다시 켜지 않는다.
 */

/** 웹(next) 프리셋의 사용자 정의 규칙이 걸리는 파일 */
export const JS_TS_FILES = ['**/*.{js,jsx,ts,tsx}'];

/** import { React } from 'react' 금지 (default import 권장 or 불필요) */
export const REACT_DEFAULT_IMPORT = {
  name: 'react',
  importNames: ['default'],
  message: "Import named exports from 'react' instead.",
};

/**
 * 상대 경로 import 금지 패턴 (alias 사용 권장).
 *
 * `no-restricted-imports`는 블록이 겹치면 **덮어쓰기**라, 소비 프로젝트가 이 규칙을 다시 선언할 때
 * 패턴을 복사하면 그 블록이 적용되는 파일에서만 상대 경로가 조용히 허용될 수 있다. 다시 선언할 때는 이 상수를 쓴다.
 */
export const NO_RELATIVE_IMPORTS = ['../*', './*'];

/** 공통 규칙 (Prettier · 일반 JS/TS · TypeScript · Import 정렬 · 포맷 규칙 해제) */
export const baseRules = {
  // =================================================================
  // Prettier 규칙
  // =================================================================
  'prettier/prettier': 'error',

  // =================================================================
  // 일반 JS/TS 규칙
  // =================================================================
  'no-use-before-define': 'error', // 변수 선언 전에 사용 불가능
  'object-shorthand': ['error', 'always'], // 객체 리터럴에서 축약 구문 사용 강제
  'arrow-body-style': ['error', 'as-needed'], // 화살표 함수에서 불필요한 중괄호 사용 금지
  'prefer-arrow-callback': 'error', // 콜백 함수에서 화살표 함수 사용 강제
  eqeqeq: ['error', 'always'], // == 대신 === 사용 강제
  'padding-line-between-statements': [
    'error',
    { blankLine: 'always', prev: '*', next: 'return' }, // return 문 앞에는 항상 빈 줄
    { blankLine: 'always', prev: ['const', 'let', 'var'], next: '*' }, // 변수 선언 후에는 항상 빈 줄
    { blankLine: 'any', prev: ['const', 'let', 'var'], next: ['const', 'let', 'var'] }, // 변수 선언끼리는 붙여도 됨
  ],
  'prefer-destructuring': [
    'error',
    {
      VariableDeclarator: {
        array: false,
        object: true, // 변수 선언 시 객체 구조 분해 할당 강제
      },
      AssignmentExpression: {
        array: false,
        object: false,
      },
    },
  ],

  // =================================================================
  // TypeScript 규칙
  // =================================================================
  '@typescript-eslint/array-type': 'off', // string[] 이나 Array<string> 모두 사용 허용
  '@typescript-eslint/ban-ts-comment': 'off', // ts-ignore 사용 허용
  '@typescript-eslint/no-explicit-any': 'error', // any 타입 사용 금지
  '@typescript-eslint/no-require-imports': 'error', // require import 사용 금지
  '@typescript-eslint/no-empty-object-type': 'error', // 빈 객체 타입 사용 금지
  '@typescript-eslint/no-unused-vars': [
    'warn',
    {
      argsIgnorePattern: '^_', // _로 시작하는 인자는 미사용 허용
      varsIgnorePattern: '^_', // _로 시작하는 변수는 미사용 허용
    },
  ],
  '@typescript-eslint/naming-convention': [
    'error',
    // camelCase 변수, PascalCase 변수, UPPER_CASE 변수 허용
    {
      selector: 'variable',
      format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
    },
    // camelCase 함수, PascalCase 함수 허용
    {
      selector: 'function',
      format: ['camelCase', 'PascalCase'],
    },
    // PascalCase 클래스, interfaces, type aliases, enums 허용
    {
      selector: 'typeLike',
      format: ['PascalCase'],
    },
    // interface 앞에 I 사용 불가
    {
      selector: 'interface',
      format: ['PascalCase'],
      custom: {
        regex: '^I[A-Z]',
        match: false,
      },
    },
    // typeAlias 앞에 T 사용 불가
    {
      selector: 'typeAlias',
      format: ['PascalCase'],
      custom: {
        regex: '^T[A-Z]',
        match: false,
      },
    },
    // typeParameter 앞에 T 사용 불가
    {
      selector: 'typeParameter',
      format: ['PascalCase'],
      custom: {
        regex: '^T[A-Z]',
        match: false,
      },
    },
  ],

  // =================================================================
  // Import 규칙
  // =================================================================
  // 'import/no-cycle': 'error', // 순환 참조(Circular Dependency) 금지 (시간이 너무 오래 걸리기 때문에 off)
  'no-restricted-imports': ['error', { patterns: NO_RELATIVE_IMPORTS }],
  'import/order': [
    'error',
    {
      alphabetize: {
        order: 'asc', // 알파벳 오름차순으로 정렬 (A → Z)
        caseInsensitive: true, // 대소문자 구분 없이 정렬
      },
      'newlines-between': 'always', // 각 import 그룹 간에 항상 한 줄을 띄움
      groups: [['builtin', 'external'], 'internal', 'unknown', ['parent', 'sibling'], 'index'],
      distinctGroup: false,
      pathGroups: [
        {
          pattern: 'react',
          group: 'external',
          position: 'before',
        },
        {
          pattern: '@/**', // src 폴더 alias
          group: 'internal',
          position: 'before',
        },
      ],
      pathGroupsExcludedImportTypes: ['react'], // react 제외
    },
  ],
  'import/newline-after-import': 'warn',

  // =================================================================
  // 기타 오버라이드 (Standard 등)
  // =================================================================
  // Prettier와 충돌하는 포맷팅 관련 규칙 (Prettier가 관리)
  'comma-dangle': 'off', // 후행 쉼표 (Trailing Comma)
  'no-global-assign': 'off', // 전역 변수 재할당 금지 (필요 시 Prettier/TS가 처리)
  quotes: 'off', // 따옴표 스타일 (Single/Double)
  'space-before-function-paren': 'off', // 함수 정의 앞 공백
};
