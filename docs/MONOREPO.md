# 모노레포 구조

`next-hansu`는 pnpm 워크스페이스 모노레포입니다.

## 1. 프로젝트 지도

| 경로                        | 프로젝트                                                        | 패키지명                       |
| --------------------------- | --------------------------------------------------------------- | ------------------------------ |
| `apps/web/`                 | Next.js 웹 앱                                                   | `next-hansu-web`              |
| `apps/server/`              | 서버. 커서 릴레이 서버(`src/`, 배포 `deploy/`)와 로컬 Supabase 스택·DB 마이그레이션(`supabase/`)·그 스크립트 | `next-hansu-server`           |
| `packages/contracts/`       | 서버·웹이 공유하는 계약(커서 릴레이 와이어 프로토콜 타입·상수)  | `@next-hansu/contracts`       |
| `packages/tsconfig/`        | 공통 tsconfig 프리셋                                            | `@next-hansu/tsconfig`        |
| `packages/eslint-config/`   | 공통 ESLint 프리셋                                              | `@next-hansu/eslint-config`   |
| `packages/prettier-config/` | 공통 Prettier 설정                                              | `@next-hansu/prettier-config` |

- 각 프로젝트의 작업 규칙은 `apps/<프로젝트>/CLAUDE.md`에 있습니다. 그 문서의 경로 표현은 그 프로젝트 루트 기준입니다.
- 웹은 정적 파일로 빌드해 Cloudflare Pages 에 배포합니다. 설정과 순서는 [`apps/web/docs/DEPLOY.md`](../apps/web/docs/DEPLOY.md)에 있습니다.

## 2. 명령 실행

- 검사·빌드·패키지 설치 등 프로젝트 명령은 해당 `apps/<프로젝트>`에서 실행합니다. 패키지 설치는 그 폴더에서 `pnpm add`를 씁니다.
- 레포 루트에서 특정 프로젝트 명령만 돌릴 때는 `pnpm --filter <패키지명> <명령>`을 씁니다(예: `pnpm --filter next-hansu-web build`).
- 코드 검사 명령: 그 프로젝트에서 `pnpm check`. 레포 루트의 `pnpm check`는 레포 루트 스크립트의 lint·스펙 테스트를 돌린 뒤
  모든 워크스페이스의 `check`를 의존 순서대로 하나씩 돌립니다.
- 로컬 개발 서버·worktree 명령은 레포 루트에서 실행합니다([LOCAL_DEV.md](./LOCAL_DEV.md)).

### 검사 스크립트 규약

모든 프로젝트(검사 스크립트가 있는 패키지 포함)가 같은 이름을 씁니다. pre-commit·레포 루트 `check`가 이 이름으로 워크스페이스를 고르므로 이름을 바꾸지 않습니다.

| 스크립트       | 용도                                                                                     |
| -------------- | ---------------------------------------------------------------------------------------- |
| `lint`         | ESLint, 자동 수정 포함                                                                   |
| `lint:ci`      | ESLint, 수정 없음                                                                        |
| `typecheck`    | `tsc --noEmit`                                                                           |
| `test`         | 단위 테스트                                                                              |
| `check`        | 로컬 검사. `lint`·typecheck·test 를 병렬로 돌리고 하나가 실패하면 나머지를 멈춘다       |
| `check:ci`     | CI 검사. `lint:ci`를 쓰고 하나가 실패해도 나머지를 끝까지 돌린다                         |
| `check:commit` | pre-commit 검사. lint 를 빼고(lint-staged 가 한다) typecheck·test 만 돌린다              |

- TypeScript 소스가 없는 프로젝트는 `typecheck`를 두지 않고 `check*`가 lint·test 만 부릅니다(지금은 모든 프로젝트에 있다).
- 테스트할 로직이 없는 패키지는 `test`를 두지 않고 `check*`가 lint·typecheck 만 부릅니다(`packages/contracts`). `check:commit`은 `typecheck`입니다.
- lint-staged 설정은 프로젝트마다 `package.json`에 두고 모두 `eslint --fix`를 씁니다.

## 3. 레포 루트

- 레포 루트에는 공통 도구(husky, lint-staged, commitlint, 여러 프로젝트에 걸친 로컬 개발 스크립트 `scripts/dev/`)만 둡니다.
  루트 devDependency 는 `pnpm add -D -w <pkg>`로 추가합니다.
- `scripts/dev/`는 레포 루트의 ESLint 설정(`eslint.config.mjs`)으로 검사하고(`pnpm lint`), 스펙은 `pnpm test:scripts`로 돌립니다.
- 서버 스크립트(`apps/server/scripts/`)는 레포 루트의 `scripts/dev/`(체크아웃 정보·스택 env)를 상대 경로로 가져다 씁니다.
  반대 방향(레포 루트 → 서버 스크립트)은 import 하지 않고 서버의 `pnpm` 스크립트를 실행합니다(예: `pnpm dev`가 `apps/server`의 `pnpm db:start`를 부른다).
- 병렬 작업용 worktree 는 `pnpm -w wt`로 만들고 정리합니다([LOCAL_DEV.md](./LOCAL_DEV.md) §6).
- Node 버전은 `.nvmrc`(24.19.0)와 각 `package.json`의 `engines`로 고정하고, `pnpm-workspace.yaml`의 `engineStrict: true`로 강제합니다.
- 커밋 훅:
  - pre-commit(`.husky/pre-commit`): lint-staged(스테이징된 파일) → 바뀐 워크스페이스와 그것에 의존하는 워크스페이스의
    `check:commit`(`pnpm --filter "...[HEAD]"`). 검사 대상은 pnpm 의존 그래프가 정하므로 워크스페이스를 더하거나 의존을 바꿔도 훅을 고치지 않습니다.
  - commit-msg(`.husky/commit-msg`): commitlint(`.github/commitlint.config.mjs`).

## 4. 공통 설정 프리셋

- tsconfig·ESLint·Prettier 설정은 `packages/{tsconfig,eslint-config,prettier-config}`의 프리셋을 각 프로젝트가 확장합니다.
  여러 프로젝트에 걸리는 규칙은 프리셋에서, 한 프로젝트에만 걸리는 규칙은 그 프로젝트 설정 파일에서 고칩니다.

| 프리셋                                  | 쓰는 곳                                                   |
| --------------------------------------- | --------------------------------------------------------- |
| `@next-hansu/tsconfig/base.json`       | 엄격 검사 묶음. `next.json`·`node.json`·`library.json`이 상속한다 |
| `@next-hansu/tsconfig/next.json`       | 웹(`apps/web/tsconfig.json`)                              |
| `@next-hansu/tsconfig/node.json`       | 서버(`apps/server/tsconfig.json`). 서버는 esbuild 로 번들하므로 모듈 해석을 `bundler`로 바꿔 쓴다 |
| `@next-hansu/tsconfig/library.json`    | 플랫폼 중립 패키지(`packages/contracts`). 플랫폼 전역(DOM·Node) 없이 타입 검사만 한다 |
| `@next-hansu/eslint-config/next`       | 웹(Next Core Web Vitals + TypeScript + 공통 규칙 + React·Tailwind) |
| `@next-hansu/eslint-config/node`       | 서버(`apps/server`), 레포 루트(`scripts/dev`, `packages/*`), `packages/contracts`(자체 설정) |
| `@next-hansu/eslint-config/base`       | 공통 규칙(`baseRules`)과 import 제한 상수. 프리셋이 펼쳐 쓴다 |
| `@next-hansu/prettier-config`          | 모든 프로젝트·레포 루트. 플러그인(Tailwind 등)은 프로젝트의 `.prettierrc.mjs`가 더한다 |

- ESLint 플러그인은 `@next-hansu/eslint-config`의 의존성이므로 프로젝트에 직접 추가하지 않습니다.
- 프리셋을 바꾸면 모든 워크스페이스의 검사를 돌립니다(레포 루트에서 `pnpm check`).

## 5. 공통 패키지

각 패키지의 규칙은 그 패키지의 README 가 기준입니다.

- 서버와 웹이 주고받는 데이터의 모양(커서 릴레이 와이어 프로토콜의 프레임 타입)과, 양쪽이 같은 값으로 지켜야 하는 계약 상수(종료 코드·크기 제한·
  타임아웃·이벤트 이름 형식 등)는 `packages/contracts`(`@next-hansu/contracts`)가 정의합니다. 빌드하지 않고 TS 소스를 그대로 내보내며
  서버는 esbuild·tsx·Vitest 가, 웹은 Next(`transpilePackages`)·Vitest 가 컴파일합니다. 규칙(의존성 없음, 플랫폼 API 금지, 빌드하지 않는 이유,
  배포 순서)은 [`packages/contracts/README.md`](../packages/contracts/README.md)를 따릅니다.
- 계약 패키지는 자체 `lint`·`typecheck`·`check*` 스크립트와 ESLint 설정을 가집니다. 레포 루트의 `pnpm lint`는 이 패키지를 건너뛰고,
  레포 루트의 `pnpm check`가 워크스페이스 `check`로 돌립니다. 설정 프리셋(`packages/{tsconfig,eslint-config,prettier-config}`)은 §4 입니다.

## 6. 외부 의존성 버전

- 둘 이상의 패키지가 쓰는 외부 의존성의 버전은 `pnpm-workspace.yaml`의 `catalog:` 한 곳에서 정하고, 각 `package.json`은
  `"<이름>": "catalog:"`로 적습니다. `peerDependencies` 선언도 같습니다.
- 한 패키지만 쓰는 의존성은 그 `package.json`에 버전을 적습니다. 두 번째 패키지가 쓰기 시작하면 catalog 로 올립니다.

### 버전 올리기 (catalog 의존성)

1. 새 버전을 확인합니다: `pnpm outdated -r <이름>`
2. `pnpm-workspace.yaml`의 `catalog:`에서 그 줄의 버전만 고칩니다. `^` 등 기존 범위 표기는 유지합니다.
3. 레포 루트에서 `pnpm install`을 실행합니다. `pnpm-lock.yaml`에서는 그 의존성 항목만 바뀌어야 합니다.
4. 그 의존성을 쓰는 프로젝트마다 코드 검사를 돌립니다.

`pnpm update`는 쓰지 않습니다. `-r` 없이 루트에서 실행하면 아무것도 바꾸지 않고 `Done`으로 끝나고, `-r`을 붙이면 무관한 전이 의존성과
`package.json` 포맷까지 바꿉니다.
