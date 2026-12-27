# 배포 (Cloudflare Pages)

웹은 서버 없이 **정적 파일**로 빌드해 Cloudflare Pages 무료 플랜에 올린다. 데이터와 권한은 브라우저가 Supabase 에 직접 묻고 DB(RLS · RPC)가 막는다. 커서 릴레이만 따로 배포한다([릴레이 배포](../../server/deploy/docs/README.md)).

## 코드에서 지킬 것

- 서버 액션, 라우트 핸들러의 동적 응답, `cookies()`·`headers()`, 미들웨어(`proxy.ts`), `[id]` 라우트를 쓸 수 없다. 서버 컴포넌트는 **빌드할 때 한 번** 실행된다.
- 값이 필요한 화면은 쿼리로 받는다(`/rooms?id=<id>`). 주소는 [paths.ts](../src/shared/utils/paths.ts)의 함수로 만든다.
- 비밀값은 둘 곳이 없다. 빌드에 들어간 값과 화면 파일은 누구나 받을 수 있다. 비밀값이 필요한 일은 DB 가 한다([Slack 알림](../src/shared/lib/slack/README.md)).
- 이미지를 줄여 주는 서버가 없다. `public/`에 넣기 전에 화면에 보이는 크기에 맞춰 줄인다.
- 응답 헤더는 [public/_headers](../public/_headers)에 둔다.

## 빌드 확인

```bash
pnpm build   # out/ 에 정적 파일
pnpm start   # out/ 을 Pages 와 같은 방식으로 http://localhost:3100 에서 실행 (처음에는 wrangler 를 내려받는다)
```

`pnpm build`는 `.env.local`의 Supabase 를 본다.

## Pages 프로젝트 설정

GitHub 저장소를 연결한다. `main`에 push 하면 운영에, 다른 브랜치에 push 하면 미리보기 주소에 배포된다. **미리보기도 운영 Supabase 를 쓴다.**

| 항목                   | 값           |
| ---------------------- | ------------ |
| Production branch      | `main`       |
| Framework preset       | None         |
| Root directory         | `apps/web`   |
| Build command          | `pnpm build` |
| Build output directory | `out`        |

환경변수는 Production 과 Preview 양쪽에 넣는다. `NEXT_PUBLIC_*`은 빌드할 때 코드에 박히므로, 바꾸면 다시 배포해야 반영된다.

| 이름                                   | 값                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------- |
| `NODE_VERSION`                         | `24.19.0` (레포 루트의 `.nvmrc`)                                          |
| `PNPM_VERSION`                         | `10.30.0` (레포 루트 `package.json`의 `packageManager`)                   |
| `NPM_TOKEN`                            | `@dodagames` 패키지를 읽는 GitHub 토큰(`read:packages`). **Secret 으로 넣는다** |
| `NEXT_PUBLIC_SUPABASE_URL`             | 운영 Supabase 주소                                                        |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 운영 Supabase 의 publishable 키                                           |
| `NEXT_PUBLIC_CURSOR_RELAY_URL`         | 운영 릴레이 주소(`wss://…/cursor`)                                        |

`QA_LOGIN`은 넣지 않는다.

무료 플랜의 한도는 한 달 빌드 500회, 사이트 하나에 파일 20,000개, 파일 하나에 25MiB 다([공식 문서](https://developers.cloudflare.com/pages/platform/limits/), 2026-12-27 확인).

## 주소를 연결할 때 함께 바꾸는 곳

하나라도 빠지면 그 기능만 조용히 안 된다.

| 곳                                                       | 값                                                                   | 빠지면                               |
| -------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------ |
| Pages 의 Custom domains                                  | `hansu.app`                                                          | 사이트가 열리지 않는다               |
| Cloudflare Redirect Rules                                | `www.hansu.app` → `https://hansu.app` (경로와 쿼리 유지, 301)        | `www` 주소가 열리지 않는다           |
| Supabase Auth 의 URL Configuration                       | Site URL `https://hansu.app`, Redirect URLs `https://hansu.app/**`   | Google 로그인 뒤 다른 주소로 간다    |
| 릴레이의 `ALLOWED_ORIGINS`([운영](../../server/deploy/docs/operations.md)) | `https://hansu.app`                                | 커서가 늘 Supabase 로만 오간다       |
| [env.ts](../src/features/analytics/env.ts)의 `PRODUCTION_HOST`와 DB 의 `private.is_production_origin` | 이미 `hansu.app`을 담고 있다 | 손님의 기록과 알림이 걸러진다 |

미리보기 주소에서 Google 로그인을 시험하려면 Redirect URLs 에 `https://<프로젝트>.pages.dev/**`도 더한다.

## 처음 옮기는 순서

방 화면과 초대 링크의 주소가 바뀌므로 수업이 없는 시간에 한다. 전에 복사해 둔 `/rooms/<id>`·`/invite/<token>` 링크는 열리지 않는다.

1. 운영 DB 에 마이그레이션을 적용한다([LOCAL_DEV.md](../../../docs/LOCAL_DEV.md) §8). 먼저 하지 않으면 저장 실패 알림이 동작하지 않는다.
2. `main`에 push 하고, 위 설정으로 Pages 프로젝트를 만들어 첫 배포를 한다.
3. Vault 에 웹훅 주소를 넣는다([Slack 알림](../src/shared/lib/slack/README.md)). push 전에 넣으면 이전 웹과 DB 가 같은 신청을 두 번 알린다.
4. `pages.dev` 주소에서 홈, 로그인, 복기실 만들기와 초대, 관리 화면을 확인한다.
5. 위 표대로 `hansu.app`을 연결한다. `hansu.app`에서 Google 로그인과 상담 신청(Slack 도착까지)을 확인한다.
6. Vercel 프로젝트의 Git 연결을 끊고 환경변수의 웹훅 주소를 지운다.

## 되돌리기

Pages 의 Deployments 에서 이전 배포를 골라 Rollback 한다. DB 는 함께 되돌아가지 않는다.
