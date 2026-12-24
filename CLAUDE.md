# CLAUDE.md

## 준수 사항

- 대답은 한국어로 하세요.
- 코드 수정 시 불필요하게 주석을 제거하지 마세요.
- 문서/코드 수정 시 별도의 지시 없이 히스토리를 남기지 마세요.

## CLAUDE.md 작성 규칙

- 루트 `CLAUDE.md`에는 레포 공통 지시를, 한 프로젝트에만 해당하는 지시는 `apps/<프로젝트>/CLAUDE.md`에 적습니다.

## 문서 (Docs)

- 작업 전에 대상 폴더와 그 상위 폴더의 문서(폴더 안 `.md` 또는 `docs/`)를 먼저 확인하세요.
- 문서를 추가·이동할 때는 [`docs/DOCUMENTS.md`](./docs/DOCUMENTS.md)의 위치 규칙을 따르세요.
- 방문자에게 말을 거는 문구(첫 화면·메타데이터 등)나 검색 노출을 다룰 때는 [`docs/marketing/README.md`](./docs/marketing/README.md)에서 시작하세요.

## 모노레포 (Monorepo)

- `next-hansu`는 pnpm 워크스페이스 모노레포입니다. 구조·명령·공통 설정 규칙은 **[`docs/MONOREPO.md`](./docs/MONOREPO.md)를 먼저 참고**하세요.
- 각 프로젝트를 작업할 때는 **그 프로젝트의 `apps/<프로젝트>/CLAUDE.md`를 따르세요.** 그 문서의 경로는 프로젝트 루트(`apps/<프로젝트>`) 기준입니다.
  - 웹(Next.js): [`apps/web/CLAUDE.md`](./apps/web/CLAUDE.md)
  - 서버(로컬 Supabase 스택·DB 마이그레이션): [`apps/server/CLAUDE.md`](./apps/server/CLAUDE.md)
- 패키지 매니저는 **pnpm**입니다. 프로젝트 명령(검사·빌드·패키지 설치)은 해당 `apps/<프로젝트>`에서 실행하고, package.json 에 정의된 스크립트를 사용하세요.

## 코드 검사 (Code Check)

- 코드 변경 후에는 그 프로젝트(또는 패키지)에서 코드 검사 명령 `pnpm check`로 검사를 진행하세요.
  공통 설정 프리셋(`packages/*`)이나 레포 루트 스크립트(`scripts/dev/`)를 고쳤다면 레포 루트에서 `pnpm check`를 실행하세요.
  본인이 작성한 코드에 의해서 생긴 에러는 반드시 해결해야 합니다.

## Skills

- @dodagames/go 패키지의 skill은 apps/web/node_modules/@dodagames/go/.agent/skills/@dodagames-go 폴더에 있습니다(웹 프로젝트의 의존성). 사용법은 해당 폴더내 overview.md를 참고하세요.

## 로컬 개발 환경 (Local Dev)

- 로컬 개발·worktree 명령은 레포 루트에서 실행합니다(하위 폴더에서는 `pnpm -w <명령>`). 자세한 규칙(포트·로그인·동시 실행 제약 등)은 [`docs/LOCAL_DEV.md`](./docs/LOCAL_DEV.md)를 참고하세요.
- dev 서버는 레포 루트의 `pnpm dev`(로컬 Supabase 스택 + 웹, Docker 필요)로 띄우세요. 운영 Supabase 를 볼 때만 `pnpm dev:web`(= `apps/web`의 `pnpm dev:remote`)을 사용하세요.
- DB·Supabase CLI·마이그레이션 규칙은 [`apps/server/CLAUDE.md`](./apps/server/CLAUDE.md)를 따르세요. `supabase db push`는 금지입니다.
- worktree 는 `git worktree add` 대신 `pnpm wt new`(레포 어디서든 `pnpm -w wt new`)로 만드세요. 단, 새 브랜치 생성은 Git 가이드대로 명시적 지시가 있을 때만 합니다.

## Git 가이드 (Git Guide)

- git commit 시 commit lint 규칙(`.github/commitlint.config.mjs`, commit-msg 훅이 검사)을 준수하세요.
- commit 메세지에 `Co-authored-by`를 사용하지 마세요.
- 별도의 명시적 지시가 없으면 새 브랜치를 생성하지 마세요.
