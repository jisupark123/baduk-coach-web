# @next-hansu/contracts

서버(`apps/server`)와 웹(`apps/web`)이 주고받는 데이터의 모양을 한 곳에서 정의한다. 지금은 커서 릴레이 와이어 프로토콜
(`src/cursor-relay/`)의 프레임 타입과, 양쪽이 같은 값으로 지켜야 하는 상수(경로·종료 코드·크기 제한·타임아웃·이벤트 이름 형식·레이트 리밋)가 있다.
양쪽이 이 패키지를 import 하므로 계약을 바꾸면 두 프로젝트의 typecheck·테스트가 함께 걸린다.

## 규칙

- **타입과, 서버·웹이 같은 값으로 지켜야 하는 계약 상수·순수 함수만 둔다.** 의존성을 두지 않는다(순수 TS).
  - 값은 타입과 다른 파일에 둔다(`cursor-relay/frames.ts` 타입, `cursor-relay/rules.ts` 값).
  - 한쪽만 쓰는 값은 그 프로젝트에 둔다(예: 서버의 방당 연결 수는 `apps/server/src/limits.ts`, 웹의 재연결 백오프는 웹 코드).
  - 프레임 파싱처럼 방향이 다른 검증은 각자 둔다(서버 `apps/server/src/frame.ts`, 웹 `cursor-relay-protocol.ts`).
- Node 전용·브라우저 전용 API(`process`, `Buffer`, `window`, `TextEncoder` 등)를 쓰지 않는다. tsconfig(`@next-hansu/tsconfig/library.json`)가
  플랫폼 전역 없이(`lib: es2022`, `types: []`) 검사하므로 쓰면 `pnpm typecheck`가 깨진다.
- 파일 사이 import 는 상대 경로를 쓴다. 소비 프로젝트마다 경로 별칭(`@/*`)이 가리키는 곳이 달라서다(이 패키지의 `eslint.config.mjs`가 허용한다).
- 공개하는 이름은 `src/index.ts`에서 내보낸다. 소비 프로젝트는 `@next-hansu/contracts`만 import 한다.
- 이름에 계약 범위를 붙인다(`RELAY_*`, `Relay*Frame`). 다른 계약이 더해져도 소비 프로젝트에서 이름이 겹치지 않게 한다.

## 빌드하지 않는다 — TS 소스를 그대로 내보낸다

`package.json`의 `exports`가 `./src/index.ts`를 바로 가리킨다. `dist`도 빌드 스크립트도 없다. 소비 프로젝트의 도구가 각자 소스를 컴파일한다.

| 소비자                         | 이 패키지를 읽는 방법                                                                               |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| 서버 번들(`pnpm build`, esbuild) | 소스를 그대로 번들에 넣는다. `dist/server.mjs`는 여전히 단일 파일이고 이 패키지 없이 돈다             |
| 서버 개발(`tsx watch`)·Vitest     | tsx·Vite 가 TS 를 바로 컴파일한다                                                                    |
| 웹 Next(dev·build)              | `next.config.ts`의 `transpilePackages`로 앱 코드처럼 컴파일한다                                     |
| 웹 Vitest                       | Vite 가 워크스페이스 패키지(symlink 의 실제 경로가 `node_modules` 밖)를 소스로 컴파일한다              |
| tsc(양쪽 `typecheck`)           | 둘 다 `moduleResolution: bundler`라 `exports`의 `.ts`를 그대로 따라가 검사한다                       |

이렇게 고른 이유:

- 이 저장소의 소비자는 모두 번들러(esbuild·Next·Vite)이거나 TS 를 바로 돌리는 도구(tsx)다. Node 가 `node_modules` 안의 `.ts`를 직접
  실행해야 하는 소비자(예: 번들하지 않는 서버)가 없다.
- `dist`를 요구하면 그것을 먼저 빌드해야 하는 순서가 생긴다 — `pnpm dev`(tsx watch·next dev), `pnpm check`, pre-commit(`check:commit`),
  Cloudflare Pages 빌드가 각자 빌드를 먼저 부르지 않으면 깨지고, 계약을 고친 뒤 다시 빌드하지 않으면 옛 값을 읽는다. 소스를 그대로 내보내면 순서가 없다.
- 대신 소비자 쪽에 조건이 생긴다. 새 소비자를 더할 때는 그 도구가 워크스페이스 패키지의 TS 를 컴파일하는지 확인한다(Next 면 `transpilePackages`에
  더한다). Node 로 직접 실행하는 소비자가 생기면 그때 `dist` 빌드를 더한다.

## 검사

- `pnpm check`: lint·typecheck. 테스트할 로직이 없어 `test`는 두지 않는다. 계약 값이 실제로 지켜지는지는 소비 프로젝트의 테스트가 본다
  (서버 `test/relay.spec.ts`, 웹 `cursor-relay.spec.ts`).
- 이 패키지를 바꾸면 pre-commit 이 이것을 쓰는 서버·웹의 `check:commit`까지 돌린다(pnpm 의존 그래프, 레포 루트의 `docs/MONOREPO.md` §3).

## 배포 영향

서버(릴레이 VM)와 웹(Cloudflare Pages)은 따로 배포된다. 계약을 바꾸면 **이미 떠 있는 상대가 옛 계약으로 통신한다**는 점을 감안한다.

- 웹은 배포마다 바뀌지만 이미 열려 있는 브라우저 탭은 옛 번들로 돈다. 서버는 `deploy.sh`로 따로 올린다.
- 상한을 넓히는 변경(예: 프레임 크기)은 서버를 먼저 배포한 뒤 웹을 배포한다. 좁히는 변경은 그 반대다.
- 새 프레임 종류·종료 코드를 더할 때 웹의 파서는 모르는 `t`를 무시하므로 서버가 먼저 보내도 깨지지 않는다.
- 릴레이가 없거나 계약이 어긋나 붙지 못해도 웹은 Supabase 로 커서를 보낸다(`apps/web/src/features/rooms/realtime/CURSOR_TRANSPORT.md`).
