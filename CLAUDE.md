# CLAUDE.md

## 준수 사항

- 대답은 한국어로 하세요.
- 코드 수정 시 불필요하게 주석을 제거하지 마세요.
- 문서/코드 수정 시 별도의 지시 없이 히스토리를 남기지 마세요.

## 패키지 매니저 (Package Manager)

- 이 프로젝트는 패키지 매니저로 **pnpm**을 사용합니다.
- 스크립트 실행 시 `pnpm`을 사용하세요.
- lint, type, test 등 검사 시 최대한 package.json에 정의된 스크립트를 사용하세요.

## Skills

- @dodagames/go 패키지의 skill은 node_modules/@dodagames/go/.agent/skills/@dodagames-go 폴더에 있습니다. 사용법은 해당 폴더내 overview.md를 참고하세요.

## 로컬 개발 환경 (Local Dev)

- dev 서버는 `pnpm dev`(로컬 Supabase 스택 + Next, Docker 필요)로 띄우세요. 운영 Supabase 를 볼 때만 `pnpm dev:remote`를 사용하세요.
- DB·Supabase CLI 는 `pnpm db:*`·`pnpm supabase ...`를 사용하세요. worktree 에서 `supabase`를 직접 부르면 메인 스택을 건드리므로 금지합니다.
- 마이그레이션은 로컬 `pnpm db:migrate`, 운영 `pnpm db:migrate:prod`로 적용하세요. `supabase db push`는 금지입니다. 운영 적용은 `--plan` 결과를 사용자에게 보여 승인받은 뒤 `--apply=<토큰>`으로 합니다(`docs/LOCAL_DEV.md` §8).
- worktree 는 `git worktree add` 대신 `pnpm wt new`로 만드세요. 단, 새 브랜치 생성은 Git 가이드대로 명시적 지시가 있을 때만 합니다.
- 포트·로그인·동시 실행 제약 등 자세한 규칙은 `docs/LOCAL_DEV.md`를 참고하세요.
- QA 로그인(`/auth/qa-login`)·Playwright e2e(`pnpm test:e2e`)는 `docs/QA.md`를 참고하세요.

## 알려진 이슈 (Known Issues)

- 버그·에러를 디버깅하거나 모달/애니메이션/제스처 등 플랫폼 관련 기능을 다룰 때는 **먼저 `docs/KNOWN_ISSUES.md`를 참고**하세요 (RN Modal 함정, Android 렌더링 한계 등 반복 발생하는 플랫폼 이슈와 해결책을 정리한 문서).
- 새로운 이슈의 근본 원인을 파악했다면 `docs/KNOWN_ISSUES.md`의 템플릿에 맞춰 **엔트리를 추가**하세요.

## 스타일 가이드 (Style Guide)

- Tailwind CSS를 사용하세요.
- 색상은 `#hex` 하드코딩 대신 가장 가까운 **Tailwind Palette 클래스**(`bg-zinc-950`, `text-blue-500` 등)로 매칭하세요.
- 모든 치수는 arbitrary `[...px]` 대신 **Tailwind 표준 스케일**(`w-4`, `text-sm`, `rounded-xl` 등)을 사용하세요.
- 세부 색상이나 px 수치는 피그마 시안과 1:1로 일치할 필요 없으며, 가장 가까운 표준 스타일로 자연스럽게 치환하세요 (불가피하게 큰 치수만 `px` 사용).

## Git 가이드 (Git Guide)

- git commit 시 commit lint 규칙을 준수하세요.
- commit 메세지에 `Co-authored-by`를 사용하지 마세요.
- 별도의 명시적 지시가 없으면 새 브랜치를 생성하지 마세요.
