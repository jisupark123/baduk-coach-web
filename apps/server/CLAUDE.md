# CLAUDE.md — 서버 (apps/server)

서버 프로젝트입니다. 커서 릴레이 서버(`src/`, 배포 구성 `deploy/`)와 로컬 Supabase 스택·DB 마이그레이션(`supabase/`), 그 스크립트(`scripts/`)가
있습니다. 이 문서의 경로는 `apps/server` 기준입니다. 레포 공통 규칙은 레포 루트의 `CLAUDE.md`를 따릅니다.

## 명령

- 검사·패키지 설치는 이 폴더에서 실행하세요: `pnpm check`(lint·typecheck·test — 스크립트 스펙과 릴레이 Vitest), `pnpm add <pkg>`.
- 릴레이 개발 실행은 `pnpm dev`(스택 + 릴레이) 또는 `pnpm dev:relay`(스택이 떠 있을 때 릴레이만), 배포용 번들은 `pnpm build`(→ `dist/server.mjs`)입니다.
  웹까지 함께 띄울 때는 레포 루트의 `pnpm dev`를 씁니다.
- 스택·마이그레이션 명령(`pnpm db:*`, `pnpm supabase ...`, `pnpm test:db`)은 이 폴더에서 실행합니다. 명령 표와 동작은 레포 루트의
  `docs/LOCAL_DEV.md` §2·§4 를 참고하세요.
- 로컬 Google 로그인 키 등 스택 env 는 이 폴더의 `.env.local`입니다(레포 루트의 `docs/LOCAL_DEV.md` §5).

## 커서 릴레이 서버

- 동작·설계·환경변수는 [`docs/CURSOR_RELAY.md`](./docs/CURSOR_RELAY.md), 운영 배포(OCI VM)는 [`deploy/docs/README.md`](./deploy/docs/README.md)를 참고하세요.
- 와이어 프로토콜(프레임 타입·종료 코드·크기 제한·타임아웃 등)의 정본은 웹과 공유하는 계약 패키지 `@baduk-coach/contracts`
  (레포 루트의 `packages/contracts`)입니다. 바꾸면 웹 코드와 함께 바꿉니다(규칙은 그 패키지의 README). 서버만 쓰는 운영 한도(방당 연결 수 등)는
  `src/limits.ts`에 둡니다.
- 순수 로직(`frame.ts`·`rooms.ts`·`rate-limit.ts`·`config.ts`·`limits.ts`)과 I/O(`relay.ts`·`supabase.ts`·`main.ts`)를 나눠 둡니다. 순수 로직은 옆의
  `*.spec.ts`, 서버 전체는 `test/relay.spec.ts`(가짜 Supabase HTTP 서버 + ws 클라이언트)로 검사합니다.
- VM 에서는 `npm install` 없이 번들 하나(`node server.mjs`)로 돕니다. 네이티브 모듈이나 번들에 넣을 수 없는 의존성을 더하지 마세요.
- 토큰은 어떤 로그에도 남기지 않습니다.

## DB · Supabase CLI

- DB·Supabase CLI 는 `pnpm db:*`·`pnpm supabase ...`를 사용하세요. worktree 에서 `supabase`를 직접 부르면 메인 스택을 건드리므로 금지합니다.
- 마이그레이션은 로컬 `pnpm db:migrate`, 운영 `pnpm db:migrate:prod`로 적용하세요. `supabase db push`는 금지입니다. 운영 적용은 `--plan` 결과를
  사용자에게 보여 승인받은 뒤 `--apply=<토큰>`으로 합니다(레포 루트의 `docs/LOCAL_DEV.md` §8).
- pgTAP DB 테스트는 `supabase/tests/database/*.test.sql`이고 `pnpm test:db`로 돌립니다(스택이 떠 있어야 합니다).
- 릴레이는 `room_members`의 RLS("멤버 목록 조회")로 방 멤버를 확인합니다. 이 정책을 바꾸면 릴레이의 멤버 확인도 달라집니다(`docs/CURSOR_RELAY.md`).

## 문서

- 커서 릴레이 서버는 [`docs/CURSOR_RELAY.md`](./docs/CURSOR_RELAY.md)를 참고하세요.
- 방·참가자 정리(RPC·pg_cron·유예 시간)는 [`docs/ROOM_CLEANUP.md`](./docs/ROOM_CLEANUP.md)를 참고하세요. 정리 시간 상수는 웹 코드와 함께 바꿉니다.
