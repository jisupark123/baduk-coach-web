# CLAUDE.md — 웹 (apps/web)

Next.js 웹 앱입니다. 이 문서의 경로는 `apps/web` 기준입니다. 레포 공통 규칙은 레포 루트의 `CLAUDE.md`를 따릅니다.

## 명령

- 검사·빌드·패키지 설치는 이 폴더에서 실행하세요: `pnpm check`(lint·typecheck·test), `pnpm build`, `pnpm add <pkg>`.
- 로컬 Supabase 스택을 보는 dev 서버는 레포 루트의 `pnpm dev`로 띄웁니다. 이 폴더의 `pnpm dev:remote`는 운영 Supabase(`.env.local`)를 봅니다.
- 웹 env 는 이 폴더의 `.env.local`입니다.

## QA · e2e

- QA 로그인(`/auth/qa-login`)·Playwright e2e(`pnpm test:e2e`)는 [`docs/QA.md`](./docs/QA.md)를 참고하세요.

## 알려진 이슈 (Known Issues)

- 버그·에러를 디버깅하거나 모달/애니메이션/제스처 등 플랫폼 관련 기능을 다룰 때는 **먼저 [`docs/KNOWN_ISSUES.md`](./docs/KNOWN_ISSUES.md)를 참고**하세요 (RN Modal 함정, Android 렌더링 한계 등 반복 발생하는 플랫폼 이슈와 해결책을 정리한 문서).
- 새로운 이슈의 근본 원인을 파악했다면 [`docs/KNOWN_ISSUES.md`](./docs/KNOWN_ISSUES.md)의 템플릿에 맞춰 **엔트리를 추가**하세요.

## 스타일 가이드 (Style Guide)

- Tailwind CSS를 사용하세요.
- 색상은 `#hex` 하드코딩 대신 가장 가까운 **Tailwind Palette 클래스**(`bg-zinc-950`, `text-blue-500` 등)로 매칭하세요.
- 모든 치수는 arbitrary `[...px]` 대신 **Tailwind 표준 스케일**(`w-4`, `text-sm`, `rounded-xl` 등)을 사용하세요.
- 세부 색상이나 px 수치는 피그마 시안과 1:1로 일치할 필요 없으며, 가장 가까운 표준 스타일로 자연스럽게 치환하세요 (불가피하게 큰 치수만 `px` 사용).
