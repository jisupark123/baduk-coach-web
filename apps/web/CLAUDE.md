# CLAUDE.md — 웹 (apps/web)

Next.js 웹 앱입니다. 이 문서의 경로는 `apps/web` 기준입니다. 레포 공통 규칙은 레포 루트의 `CLAUDE.md`를 따릅니다.

## 명령

- 검사·빌드·패키지 설치는 이 폴더에서 실행하세요: `pnpm check`(lint·typecheck·test), `pnpm build`, `pnpm add <pkg>`.
- 로컬 Supabase 스택을 보는 dev 서버는 레포 루트의 `pnpm dev`로 띄웁니다. 이 폴더의 `pnpm dev:remote`는 운영 Supabase(`.env.local`)를 봅니다.
- 웹 env 는 이 폴더의 `.env.local`입니다.
- 서버 없이 정적 파일로 배포합니다. 서버 액션·`[id]` 라우트·비밀값을 쓸 수 없으므로, 화면이나 데이터 흐름을 더하기 전에 [`docs/DEPLOY.md`](./docs/DEPLOY.md)를 확인하세요.

## 테스트 (Tests)

- **디자인이나 문구에 의존하는 테스트는 추가하지 마세요.** 동작은 그대로인데 문구·색·글꼴·크기·배치만 바꿔도 깨지는 테스트가 여기에 해당합니다.
  - 안내 문구, 버튼 이름, 에러 메시지의 내용을 기대값으로 쓰지 않습니다. 결과의 종류(에러 코드, `null` 여부, 개수)나 상태로 판정합니다.
  - 색, 글꼴 크기, 좌표, 여백, 클래스 이름, 스크린샷을 기대값으로 쓰지 않습니다.
  - e2e 는 요소를 문구로 찾지 않고 `data-testid`로 찾습니다. 자세한 기준은 [`docs/QA.md`](./docs/QA.md) §4 를 따르세요.
- 테스트가 직접 넣은 값(제목, 닉네임, 본문 등)이 그대로 나오는지 보는 것은 괜찮습니다.
- 이런 테스트를 발견하면 문구나 수치를 새 값으로 맞추지 말고, 동작을 판정하게 고치거나 지우세요.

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
