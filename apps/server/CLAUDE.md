# CLAUDE.md — 서버 (apps/server)

서버 프로젝트입니다. 지금은 로컬 Supabase 스택·DB 마이그레이션(`supabase/`)과 그 스크립트(`scripts/`)만 있습니다.
이 문서의 경로는 `apps/server` 기준입니다. 레포 공통 규칙은 레포 루트의 `CLAUDE.md`를 따릅니다.

## 명령

- 검사·패키지 설치는 이 폴더에서 실행하세요: `pnpm check`(스크립트 lint·스펙 테스트), `pnpm add <pkg>`.
- 스택·마이그레이션 명령(`pnpm db:*`, `pnpm supabase ...`, `pnpm test:db`)은 이 폴더에서 실행합니다. 명령 표와 동작은 레포 루트의
  `docs/LOCAL_DEV.md` §2·§4 를 참고하세요.
- 로컬 Google 로그인 키 등 스택 env 는 이 폴더의 `.env.local`입니다(레포 루트의 `docs/LOCAL_DEV.md` §5).

## DB · Supabase CLI

- DB·Supabase CLI 는 `pnpm db:*`·`pnpm supabase ...`를 사용하세요. worktree 에서 `supabase`를 직접 부르면 메인 스택을 건드리므로 금지합니다.
- 마이그레이션은 로컬 `pnpm db:migrate`, 운영 `pnpm db:migrate:prod`로 적용하세요. `supabase db push`는 금지입니다. 운영 적용은 `--plan` 결과를
  사용자에게 보여 승인받은 뒤 `--apply=<토큰>`으로 합니다(레포 루트의 `docs/LOCAL_DEV.md` §8).
- pgTAP DB 테스트는 `supabase/tests/database/*.test.sql`이고 `pnpm test:db`로 돌립니다(스택이 떠 있어야 합니다).

## 문서

- 방·참가자 정리(RPC·pg_cron·유예 시간)는 [`docs/ROOM_CLEANUP.md`](./docs/ROOM_CLEANUP.md)를 참고하세요. 정리 시간 상수는 웹 코드와 함께 바꿉니다.
