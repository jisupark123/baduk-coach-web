# 로컬 개발 환경

레포 루트의 `pnpm dev` 하나로 로컬 Supabase 스택·커서 릴레이 서버(서버 프로젝트 `apps/server`)와 웹 Next dev 서버(`apps/web`)를 띄웁니다.
메인 체크아웃과 worktree 가 같은 명령을 쓰고, 체크아웃마다 포트·스택이 따로라 동시에 띄워도 섞이지 않습니다. 동작의 정본은 레포 루트의
`scripts/dev/*.mjs`(여러 프로젝트를 묶는 개발 스크립트)와 `apps/server/scripts/*.mjs`(스택·마이그레이션·릴레이 개발 실행·빌드)이고 각 파일 헤더 주석에
사용법이 있습니다. 릴레이 서버 자체는 [apps/server/docs/CURSOR_RELAY.md](../apps/server/docs/CURSOR_RELAY.md)에 있습니다.

## 0. 명령 실행 위치

모노레포 구조와 명령 규칙은 [MONOREPO.md](MONOREPO.md)에 있습니다. 이 문서의 명령은 아래 위치에서 실행합니다.

| 위치          | 명령                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------ |
| 레포 루트     | `pnpm dev`, `pnpm dev:web`, `pnpm dev:server`, `pnpm dev:local-env`, `pnpm wt ...`, `pnpm check` |
| `apps/server` | `pnpm dev`, `pnpm dev:relay`, `pnpm build`, `pnpm db:*`, `pnpm supabase ...`, `pnpm test:db` |
| `apps/web`    | `pnpm dev:remote`, `pnpm build`, `pnpm start`, `pnpm test:e2e`, `pnpm test:watch`           |

- 레포 루트 명령은 하위 폴더에서도 `pnpm -w <명령>`(예: `pnpm -w dev`, `pnpm -w wt ls`)으로 부를 수 있습니다.
- 프로젝트 명령은 레포 루트에서 `pnpm --filter <패키지명> <명령>`(예: `pnpm --filter next-hansu-server db:status`)으로도 부를 수 있습니다.

## 1. 빠른 시작

필요 조건:

- Node 24.19.0(`.nvmrc`). 다른 버전이면 `pnpm install`이 멈춥니다(`engineStrict`).
- Docker Desktop 이 떠 있어야 합니다. 꺼져 있으면 `pnpm dev`·`pnpm db:start`가 바로 멈춥니다.
- 레포 루트에서 `pnpm install`

```bash
pnpm dev
```

1. 웹 포트(메인 3100)와 릴레이 포트(메인 3101)가 비어 있는지 확인합니다. 이 체크아웃에서 이전에 띄운 Next dev 서버·릴레이가 남아 잡고
   있으면 정리합니다. 다른 프로세스가 웹 포트를 잡고 있으면 멈추고, 릴레이 포트를 잡고 있으면 경고만 하고 릴레이 없이 띄웁니다.
2. `apps/server`의 `pnpm db:start`로 로컬 Supabase 스택을 띄우고(이미 떠 있으면 그대로) 미적용 마이그레이션을 적용합니다.
3. 스택의 주소·키와 릴레이 주소를 환경변수로 실어 `apps/web`에서 `next dev`를 띄웁니다(§4).
4. `apps/server`의 `pnpm dev:relay`로 커서 릴레이 서버를 띄웁니다(§4 릴레이). 릴레이 로그에는 `[relay]`가 붙습니다.
5. 터미널에 주소 표(웹·릴레이·Supabase·Studio·메일함·DB·스택 이름)를 출력하고, 웹 포트가 열리면 한 번 더 출력합니다.

실행 중 키 입력(터미널일 때만):

| 키       | 동작                                                         |
| -------- | ------------------------------------------------------------ |
| `p`      | 주소 표 다시 출력(로그에 밀려 올라갔을 때)                    |
| `r`      | 릴레이 다시 띄우기(떠 있으면 내린 뒤 띄운다)                  |
| `h`      | 도움말                                                       |
| `Ctrl+C` | 종료. 멈추면 한 번 더 누르면 강제 종료                       |

- 종료하면 Next dev 서버와 릴레이만 내려가고 **Supabase 스택은 남습니다.** 다음 `pnpm dev`가 바로 뜨게 하기 위해서입니다. 내릴 때는
  `apps/server`에서 `pnpm db:stop`.
- 릴레이가 죽어도 웹은 계속 돕니다. 웹은 릴레이에 붙지 못하면 커서를 Supabase Realtime 으로 보냅니다. 릴레이는 소스(`apps/server/src`)가
  바뀌면 다시 시작합니다(tsx watch). Next 가 끝나면 릴레이도 함께 내려갑니다.
- 릴레이가 끝났으면 `r` 키로 다시 띄웁니다. 터미널이 없을 때는 `pnpm dev` 프로세스(`scripts/dev/dev.mjs`)에 `SIGUSR2`를 보내도 같습니다
  (릴레이 장애 e2e 가 이것으로 복구한다 — [apps/web/docs/QA.md](../apps/web/docs/QA.md)). 다시 띄운 릴레이도 `pnpm dev`가 관리하므로 끌 때 함께 내려갑니다.
- `pnpm dev -- <인자>`: `--` 뒤는 `next dev`에 그대로 넘깁니다(예: `pnpm dev -- --turbo`). `--tailscale`만 이 스크립트가 받습니다(§9).
- `pnpm dev:web`(= `apps/web`의 `pnpm dev:remote`): 스택 없이 `next dev -p 3100`만 띄웁니다. `apps/web/.env.local`에 있는 운영 Supabase 를
  봅니다. 메인의 `pnpm dev`와 같은 3100 포트를 쓰므로 동시에 띄울 수 없습니다.
- `pnpm dev:server`(= `apps/server`의 `pnpm dev`): 웹 없이 로컬 Supabase 스택과 릴레이를 띄웁니다. 릴레이가 허용하는 Origin 은 이 체크아웃의
  웹 주소(`http://localhost:<웹 포트>`)입니다.

## 2. 명령

레포 루트:

| 명령                 | 동작                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm dev`           | 로컬 Supabase 스택 + Next dev 서버 + 커서 릴레이 서버(§1)                                 |
| `pnpm dev:web`       | 운영 Supabase(`apps/web/.env.local`)를 보는 Next dev 서버(포트 3100)                     |
| `pnpm dev:server`    | 로컬 Supabase 스택 + 커서 릴레이 서버(`apps/server`의 `pnpm dev`)                        |
| `pnpm dev:local-env` | 이 체크아웃의 스택·릴레이를 보는 `NEXT_PUBLIC_*` 값을 dotenv 형식으로 출력(스택이 떠 있어야 함) |
| `pnpm wt ...`        | worktree 생성·정리(§6)                                                                   |
| `pnpm check`         | 레포 루트 스크립트 lint·스펙 테스트 후 모든 워크스페이스의 `check`를 하나씩 실행([MONOREPO.md](MONOREPO.md) §2) |
| `pnpm test:scripts`  | 레포 루트 개발 스크립트(`scripts/dev/*.spec.mjs`) 스펙 테스트                             |

`apps/server`:

| 명령                       | 동작                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| `pnpm dev`                 | 스택을 띄운 뒤(`db:start`) 커서 릴레이 서버를 개발 모드로 띄운다. 레포 루트의 `pnpm dev:server`와 같다 |
| `pnpm dev:relay`           | 릴레이만 개발 모드로 띄운다(스택이 떠 있어야 함). 소스가 바뀌면 다시 시작한다                    |
| `pnpm build`               | 릴레이 서버를 단일 파일 `dist/server.mjs`로 번들한다(배포용, [CURSOR_RELAY.md](../apps/server/docs/CURSOR_RELAY.md)) |
| `pnpm db:start`            | 스택을 띄우고(이미 떠 있으면 그대로) 미적용 마이그레이션 적용                                  |
| `pnpm db:stop`             | 스택을 내린다. 데이터 볼륨은 남는다                                                            |
| `pnpm db:reset`            | DB 를 비우고 마이그레이션·seed 를 처음부터 다시 적용                                           |
| `pnpm db:status`           | 스택의 주소·키 출력                                                                            |
| `pnpm db:destroy`          | 스택을 내리고 데이터 볼륨까지 지운다                                                           |
| `pnpm db:migrate`          | 이 체크아웃의 로컬 스택에 미적용 마이그레이션 적용. `pnpm db:migrate new <이름>`은 새 파일 생성 |
| `pnpm db:migrate:prod`     | 운영 Supabase 에 미적용 마이그레이션을 확인 후 적용(§8). 메인 체크아웃 전용                    |
| `pnpm db:images`           | 스택이 쓰는 이미지 상태(있음/없음·전용/공유·크기)와 전용 이미지 용량 출력(§4 전용 이미지)      |
| `pnpm db:images:pull`      | 필요한 이미지 중 없는 것을 받는다                                                              |
| `pnpm db:images:rm`        | 이 프로젝트가 새로 받은 이미지만 지운다. 다른 프로젝트와 함께 쓰는 이미지·데이터 볼륨은 그대로   |
| `pnpm supabase <인자...>`  | 이 체크아웃의 프로젝트 ID·포트를 실어 Supabase CLI 를 부른다(예: `pnpm supabase gen types --local`). `db push`는 막혀 있다 |
| `pnpm test:db`             | pgTAP DB 테스트(`supabase/tests/database/*.test.sql`)를 이 체크아웃의 로컬 스택에서 실행([apps/web/docs/QA.md](../apps/web/docs/QA.md) §2) |
| `pnpm check`               | lint(`--fix`)·typecheck·test(스크립트 스펙 `scripts/*.spec.mjs` + 릴레이 Vitest) 동시 실행       |

`apps/web`:

| 명령                            | 동작                                                                                     |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm dev:remote`               | 운영 Supabase(`.env.local`)를 보는 Next dev 서버(포트 3100). 레포 루트의 `pnpm dev:web`과 같다 |
| `pnpm build` / `pnpm start`     | 정적 빌드(`out/`) / 빌드 결과를 Cloudflare Pages 와 같은 방식으로 실행(포트 3100)        |
| `pnpm check`                    | lint(`--fix`)·typecheck·test 동시 실행                                                   |
| `pnpm lint` / `pnpm typecheck`  | ESLint(`--fix`) / `tsc --noEmit`                                                         |
| `pnpm test` / `pnpm test:watch` | Vitest 1회 실행 / watch                                                                  |
| `pnpm test:e2e`                 | Playwright e2e(`e2e/*.e2e.ts`). 이 체크아웃의 `pnpm dev` 서버에 붙는다([apps/web/docs/QA.md](../apps/web/docs/QA.md)) |

- `pnpm --silent dev:local-env > apps/web/.env.test.local`처럼 e2e·QA 도구가 같은 값을 쓰게 할 수 있습니다.
- CLI 출력을 파일로 받을 때는 `--silent`를 붙입니다(예: `apps/server`에서
  `pnpm --silent supabase gen types --local > ../web/src/shared/lib/supabase/database.types.ts`).
- Supabase CLI 는 항상 서버 프로젝트에 설치된 `apps/server/node_modules/.bin/supabase`를 씁니다. 전역 설치본과 버전이 섞이지 않습니다.

## 3. 포트

메인 체크아웃(slot 0)은 `apps/server/supabase/config.toml`의 고정 포트를 씁니다.

| 서비스                 | 포트  |
| ---------------------- | ----- |
| 웹 (Next dev)          | 3100  |
| 커서 릴레이            | 3101  |
| Supabase API           | 55321 |
| DB (Postgres)          | 55322 |
| Studio                 | 55323 |
| 메일함 (Mailpit)       | 55324 |
| shadow DB (`db diff`)  | 55320 |

worktree 는 slot N(1~99)마다 `30000 + N*10` 블록을 씁니다(30010~30995).

| 오프셋 | 서비스       |
| ------ | ------------ |
| `+0`   | 웹           |
| `+1`   | Supabase API |
| `+2`   | DB           |
| `+3`   | Studio       |
| `+4`   | 메일함       |
| `+5`   | shadow DB    |
| `+6`   | 커서 릴레이  |

- 같은 머신의 doda(543xx·3000·5173·5555·8081, worktree 는 200xx)와 겹치지 않는 대역입니다.
- 각 worktree 의 포트는 `pnpm wt ls`나 `pnpm dev` 출력에서 확인합니다.

## 4. 동작 방식

### 웹 env

- `apps/web/.env.local`(운영 Supabase 를 가리킨다)은 **고치지 않습니다.** `pnpm dev`가 스택의 주소·키를 읽어 `NEXT_PUBLIC_SUPABASE_URL`·
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`·`NEXT_PUBLIC_SUPABASE_COOKIE_NAME`을 환경변수로 실어 `next dev`를 띄웁니다. Next 는 이미 있는
  환경변수를 `.env*` 파일보다 우선하므로 이것만으로 로컬 스택을 봅니다.
- 커서 릴레이 주소 `NEXT_PUBLIC_CURSOR_RELAY_URL`(`ws://localhost:<릴레이 포트>/cursor`)도 함께 넘깁니다.
- 세션 쿠키 이름을 체크아웃마다 다르게 둡니다(메인 `sb-next-hansu-local-auth-token`, worktree `sb-next-hansu-wt<slot>-auth-token`).
  기본 이름은 Supabase URL 호스트로 정해져 로컬 스택은 전부 `sb-127-auth-token`이 되는데, 쿠키는 포트로 격리되지 않아(localhost 전체가 공유)
  메인·worktree 를 동시에 띄우면 서로의 세션을 덮어쓰기 때문입니다.
- `NEXT_PUBLIC_SUPABASE_COOKIE_NAME`이 없으면(운영·`pnpm dev:web`) 기본 이름을 그대로 씁니다. 이름은
  `apps/web/src/shared/lib/supabase/cookie-options.ts`에서 정합니다.

### 릴레이

- `pnpm dev`·`pnpm dev:server`가 `apps/server`의 `pnpm dev:relay`(`scripts/relay-dev.mjs`)로 커서 릴레이 서버(`apps/server/src`)를 `tsx watch`로
  띄웁니다. 이 체크아웃의 스택을 보도록 환경변수를 넘깁니다(`scripts/dev/local-env.mjs`의 `relayEnv`):
  `HOST=127.0.0.1`, `PORT=<릴레이 포트>`, `SUPABASE_URL`·`SUPABASE_PUBLISHABLE_KEY`(스택 값), `ALLOWED_ORIGINS=http://localhost:<웹 포트>`.
- 상태는 `http://localhost:<릴레이 포트>/healthz`로 봅니다. 서버 설명과 운영 배포는 [apps/server/docs/CURSOR_RELAY.md](../apps/server/docs/CURSOR_RELAY.md),
  [apps/server/deploy/docs/README.md](../apps/server/deploy/docs/README.md).

### 스택

- `apps/server/supabase/config.toml`은 그대로 두고, CLI 가 읽는 `SUPABASE_*` 환경변수로 체크아웃별 값만 덮어씁니다:
  `SUPABASE_PROJECT_ID`, `SUPABASE_API_PORT`, `SUPABASE_DB_PORT`, `SUPABASE_DB_SHADOW_PORT`, `SUPABASE_STUDIO_PORT`,
  `SUPABASE_LOCAL_SMTP_PORT`, `SUPABASE_AUTH_SITE_URL`(`http://localhost:<웹 포트>`).
- 프로젝트 ID 가 다르면 컨테이너·볼륨 이름이 달라져 스택이 서로 독립입니다. 메인은 `next-hansu-web`, worktree 는
  `next-hansu-web-wt-<slug>`(slug 는 브랜치명에서 만든다)입니다. CLI 가 프로젝트 ID 를 40자에서 자르므로 긴 브랜치명의 slug 는
  앞부분 + 해시 4자로 줄여 40자 안에 맞춥니다(`slugify`, `scripts/dev/worktree-info.mjs`).
- 꺼 둔 서비스:
  - `edge_runtime`: Edge Function 이 없고, inspector 포트 8083 이 doda 와 겹칩니다.
  - `analytics`(logflare + vector): 로컬 로그 수집을 쓰지 않는데 메모리만 차지합니다.
- 스택이 이미 떠 있으면 `db:start`는 아무것도 다시 띄우지 않습니다. `config.toml`이나 env 를 바꿨다면 `pnpm db:stop && pnpm db:start`로
  다시 띄워야 반영됩니다.
- `supabase link`가 남긴 `apps/server/supabase/.temp/rest-version`의 PostgREST 이미지가 레지스트리에 없으면 `db:start`가 그 파일을
  `rest-version.unavailable`로 치우고 CLI 기본 버전으로 띄웁니다. 첫 기동에서 걸리는 함정은
  [apps/web/docs/KNOWN_ISSUES.md](../apps/web/docs/KNOWN_ISSUES.md)에 있습니다.

### 전용 이미지 지우기·다시 받기

Docker 디스크를 비울 때 이 프로젝트가 내려받은 이미지만 지우고, 필요할 때 다시 받습니다. 같은 머신의 다른 Supabase 프로젝트(doda 등)와
함께 쓰는 이미지는 지우지 않습니다. 명령은 모두 `apps/server`에서 실행합니다.

- 장부: 메인 체크아웃의 `apps/server/supabase/.temp/local-images.json`(gitignored, worktree 도 이 파일 하나를 씁니다).
  - `required`: 마지막으로 성공한 `db:start`에서 스택 컨테이너들이 쓴 이미지.
  - `owned`(전용): 이 프로젝트의 스크립트(`db:start`·`db:images:pull`)가 **새로 내려받은** 이미지. 받기 직전에 로컬에 없던 이미지만
    넣습니다. 받기 전부터 있던 이미지는 다른 프로젝트 것일 수 있어 `공유`로 보고 지우지 않습니다. 지운 뒤에도 장부에 남아 다시 받으면
    계속 전용으로 추적됩니다.
  - 장부가 없거나 깨졌으면 전용 이미지가 없는 것으로 봅니다(아무것도 지우지 않습니다).
- `pnpm db:images`로 무엇이 전용이고 얼마나 차지하는지 먼저 확인합니다(읽기 전용). 표시되는 크기는 내려받는 압축 크기이고, 디스크에서는 압축을 푼
  분량까지 차지합니다(전용 5개 기준 압축 약 0.76GB, 지우면 디스크 약 3.1GB 확보, 다시 받는 데 약 2분).
- `pnpm db:images:rm`의 안전장치:
  1. 이 프로젝트의 스택 컨테이너(메인·worktree, 멈춘 것 포함)가 하나라도 있으면 멈춥니다. 그 체크아웃에서 `pnpm db:stop`으로 내립니다.
  2. 지우는 대상은 장부의 전용 이미지 중 로컬에 있는 것뿐입니다. 전용이 아닌 이미지는 어떤 옵션으로도 지우지 않습니다.
  3. 다른 컨테이너(이 프로젝트 것이 아닌 모든 컨테이너, 멈춘 것 포함)가 쓰는 이미지는 건너뛰고 이유를 출력합니다.
  4. 다른 Supabase 프로젝트의 흔적(라벨 붙은 컨테이너·DB 볼륨)이 있는데 그 프로젝트의 컨테이너가 하나도 떠 있지 않으면, 그 프로젝트가
     어떤 이미지를 쓰는지 확인할 수 없어 멈춥니다. 그 스택을 띄운 뒤 다시 실행하거나 `--skip-shared-check`를 붙입니다
     (`pnpm db:images:rm --skip-shared-check`). 이때도 1~3 은 그대로 적용됩니다.
  - `docker rmi`는 `-f` 없이 부르므로 쓰는 컨테이너가 있으면 Docker 가 거부합니다. 지우지 못한 이미지는 보고하고 장부에 남깁니다.
- 필요한 이미지가 없으면 `pnpm dev`·`pnpm db:start`는 이미지를 저절로 받지 않고 없는 이미지 목록과 함께 멈춥니다. 장부가 없을 때(처음
  쓰는 머신)도 마찬가지입니다. `pnpm db:images:pull`로 받은 뒤 다시 실행합니다. 이 체크아웃의 스택이 이미 떠 있으면 검사하지 않습니다.
  - 장부가 없으면 `db:images:pull`은 스택을 한 번 띄워 CLI 가 받게 하고 장부를 만든 뒤, 그 호출이 띄운 스택을 내립니다(원래 떠 있었으면
    그대로 둡니다).
  - CLI 업그레이드 등으로 이미지 버전이 바뀌면 `db:start`가 새 버전을 받고 전용으로 기록합니다. 이전 버전 이미지도 전용으로 남아
    `db:images`에 따로 표시되고 `db:images:rm` 대상이 됩니다.
- 데이터 볼륨은 이 명령들이 건드리지 않습니다. 볼륨까지 지우려면 `pnpm db:destroy`를 씁니다.

### 마이그레이션

- 새 볼륨이면 스택을 띄울 때 마이그레이션이 모두 적용됩니다. 볼륨이 남아 있던 스택은 `db:start`가 그 뒤에 생긴 미적용 마이그레이션만
  적용합니다.
- 적용에 실패하면 경고만 남기고 넘어갑니다. 이미 적용한 마이그레이션 파일을 고쳤거나 브랜치를 바꿨다면 `pnpm db:reset`으로 처음부터 다시
  적용합니다.
- pg_cron 작업(방치된 방 정리, 10분마다)은 로컬 스택에서도 돕니다. 10분 넘게 아무도 열어 두지 않은 로컬 방은 자동으로 지워집니다.

## 5. 로그인 (게스트 / Google)

로컬 스택은 기본적으로 **게스트(익명) 로그인만** 됩니다(`enable_anonymous_sign_ins = true`). 게스트 로그인은 초대 링크에서만 부르고,
게스트는 방을 만들 수 없습니다(`create_room` RPC 가 거부 — `apps/web/src/features/auth/api/sign-in.ts`). 방 만들기까지 확인하려면 Google 로그인이
필요합니다.

Google 없이 방을 만들 수 있는 회원으로 로그인하려면 QA 로그인(`http://localhost:<웹 포트>/auth/qa-login?as=owner`, `pnpm dev`가 띄운 서버에서만 열림)을
씁니다. 사용법은 [apps/web/docs/QA.md](../apps/web/docs/QA.md) §1.

Google 로그인 켜기:

1. `apps/server/.env.local`에 두 값을 넣습니다. 둘 다 있으면 `db:start`가 로컬 GoTrue 에 넘기고 Google 로그인을 켭니다
   (`SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED=true`). 없으면 `db:start`가 경고를 출력합니다.

   ```bash
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=...
   SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=...
   ```

2. 이미 떠 있는 스택에는 반영되지 않으므로 `apps/server`에서 다시 띄웁니다: `pnpm db:stop && pnpm db:start`.
3. Google Cloud 콘솔의 OAuth 클라이언트 **승인된 리디렉션 URI**에 `http://127.0.0.1:55321/auth/v1/callback`을 등록합니다.

- worktree 는 API 포트가 다르므로 그 포트의 URI(`http://127.0.0.1:<API 포트>/auth/v1/callback`)도 각각 등록해야 합니다.
- worktree 의 `apps/server/.env.local`은 메인 파일을 가리키는 symlink 라 같은 키를 씁니다.

## 6. worktree

여러 작업을 동시에 돌릴 때 브랜치마다 worktree 를 따로 만듭니다. 생성·정리는 `scripts/dev/worktree.mjs`가 맡으므로 `git worktree add`를
직접 부르지 않고 아래 명령을 씁니다. 레포 어디서든 `pnpm -w wt ...`로 부를 수 있습니다.

| 명령                                 | 동작                                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| `pnpm wt new <branch>`               | worktree 생성 → 로컬 파일 연결 → 전용 개발 환경 → 전체 설치                               |
| `pnpm wt new <branch> --base <ref>`  | 새 브랜치의 시작점 지정(기본 `main`)                                                      |
| `pnpm wt new <branch> --no-install`  | 설치 생략                                                                                 |
| `pnpm wt new <branch> --no-env`      | 전용 개발 환경(포트·스택)을 두지 않는다. 그 worktree 에서는 `pnpm dev`를 쓸 수 없다        |
| `pnpm wt ls`                         | worktree 목록(slot·포트·스택)                                                             |
| `pnpm wt rm <branch\|경로> [--force]` | worktree 제거 + 전용 스택(컨테이너·볼륨) 정리(브랜치는 남김)                              |
| `pnpm wt enable [branch\|경로]`       | 전용 개발 환경을 붙이거나 env 오버라이드를 다시 만든다(기본: 현재 worktree)               |
| `pnpm wt gc`                         | 어느 worktree 에도 속하지 않는 worktree 스택(컨테이너·볼륨) 정리                          |

- 브랜치가 로컬에 있으면 그대로, origin 에만 있으면 추적 브랜치로, 둘 다 없으면 `--base`에서 새로 만듭니다.
- 위치는 메인 폴더 옆 `<메인 폴더명>.worktrees/<브랜치>`입니다(`/`는 `-`로 바꿉니다). 레포 안에 두면 tsc·eslint·vitest·Next 가 worktree
  파일까지 훑기 때문입니다. `WORKTREE_ROOT` 환경변수로 위치를 바꿀 수 있습니다.
- node_modules 는 worktree 마다 레포 루트에서 모든 워크스페이스를 설치합니다(`pnpm install --frozen-lockfile --prefer-offline`).
- `rm`은 변경 사항이 남아 있으면 git 이 거부합니다. 버려도 되는지 확인한 뒤에만 `--force`를 줍니다.
- `git worktree add`로 직접 만든 worktree 는 전용 개발 환경이 없어 `pnpm dev`·`pnpm db:*`가 멈춥니다. `pnpm wt enable`로 붙입니다.

### 로컬 파일 공유

gitignored 로컬 파일은 메인의 파일을 symlink 로 연결합니다. 대상 목록은 `scripts/dev/worktree.mjs`가 소유합니다.

| 대상                                     | 위치                                                         |
| ---------------------------------------- | ------------------------------------------------------------ |
| 프로젝트 env(`.env*`)                    | `apps/web/`(웹이 읽는 `.env.local`), `apps/server/`(스택이 읽는 `.env.local`) |
| 에이전트 설정                            | 레포 루트 `.mcp.json`, `.claude/settings.local.json`         |
| 작업 파일                                | 레포 루트 `temp/`                                            |

- worktree 에서 이 파일을 고치면 **메인의 파일이 바뀝니다.** `temp/`의 계획 문서를 모든 worktree 가 같이 보는 것도 이 때문입니다.
- 예외: 레포 루트의 `.envrc`는 연결하지 않고 worktree 마다 실파일로 만듭니다. 메인 `.envrc`를 불러온 뒤 그 worktree 의
  `SUPABASE_*`(프로젝트 ID·포트)를 덮어씁니다. direnv 가 설치되어 있으면 생성 시 바로 허용합니다. 직접 고치지 않고 `pnpm wt enable`로
  다시 만듭니다.

### 전용 개발 환경

- worktree 를 만들면 다른 worktree 가 쓰지 않는 가장 작은 slot(1~99)을 잡아 포트 블록(§3)과 프로젝트 ID 를 정합니다.
  정본은 worktree 루트의 `.worktree.json`(gitignored 실파일, `{ slot, slug, projectId }`)입니다.
- worktree 마다 Supabase 스택이 **통째로 따로** 뜹니다. 스택은 생성 시 만들지 않고, 그 worktree 에서 처음 `pnpm dev`(`db:start`)를 할 때
  뜨며 그 브랜치의 마이그레이션으로 **빈 DB** 를 만듭니다. 메인 DB 의 데이터는 복제하지 않습니다.
- `wt rm`·Claude Code 의 worktree 정리는 그 스택의 컨테이너·볼륨을 함께 지웁니다. 지우지 못했으면 `pnpm wt gc`로 정리합니다.
- **worktree 에서는 `supabase`를 직접 부르지 않습니다.** `apps/server`에서 `pnpm supabase ...`·`pnpm db:*`를 씁니다. `config.toml`의
  `project_id`는 메인 것이라 오버라이드 없이 부르면 메인 스택을 건드립니다(`supabase db reset`이면 메인 DB 가 지워집니다).
- worktree 스택은 메인과 같은 이미지 버전을 씁니다. `db:start`가 메인의 `apps/server/supabase/.temp/*-version` 파일을 worktree 로 맞추므로
  이미지를 새로 내려받지 않습니다.
- worktree 는 `supabase link`가 되어 있지 않아(`apps/server/supabase/.temp`가 연결되지 않는다) 원격 명령을 쓸 수 없습니다. 운영 마이그레이션
  (`pnpm db:migrate:prod`)도 메인 체크아웃에서만 됩니다.

### Claude Code 자동 생성

`.claude/settings.json`의 `WorktreeCreate`·`WorktreeRemove` 훅이 Claude Code 의 worktree 생성·정리를 이 스크립트로 넘깁니다.
`claude --worktree`, `EnterWorktree`, 서브에이전트의 `isolation: "worktree"`로 만든 worktree 도 `pnpm wt new`와 같은 준비(연결·전용 개발
환경·설치)를 받습니다.

- 브랜치는 `worktree-<이름>`으로 만들고, 세션이 보던 커밋(HEAD)에서 시작합니다. 커밋하지 않은 변경은 따라가지 않습니다.
- 정리할 때 worktree 는 변경 사항이 있어도 지우고, 브랜치는 병합된 경우에만 지웁니다.

## 7. 동시 실행 제약

모든 체크아웃이 같은 머신의 Docker 자원을 공유합니다.

| 자원                | 규칙                                                                                                                                         |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 스택 메모리         | 스택 하나가 Docker 메모리를 약 850MB(실측) 씁니다. Docker VM 은 약 4GB 입니다.                                                                 |
| worktree 스택 수    | worktree 에서 `db:start`를 할 때 다른 worktree 스택이 이미 2개(`WT_MAX_RUNNING`, 기본 2) 떠 있으면 멈춥니다. 메인 스택은 세지 않습니다.          |
| doda                | 포트 대역이 겹치지 않아 동시에 띄울 수 있습니다(§3). 메모리는 함께 나눠 씁니다. 운영 서비스와 함께 쓰는 서버에서는 한쪽만 띄웁니다(§10).                                                                |
| 웹 포트             | 체크아웃마다 다른 포트라 동시에 띄울 수 있습니다.                                                                                             |

- 안 쓰는 스택은 그 체크아웃의 `apps/server`에서 `pnpm db:stop`으로 내립니다.

## 8. 원격 반영 주의

메인 체크아웃의 `apps/server`는 운영 Supabase 프로젝트에 `supabase link`되어 있습니다. 원격 명령은 **운영 프로젝트에 바로 반영**되므로
의도했을 때만 씁니다. 로컬 스택만 다룰 때는 `pnpm db:*`를 쓰고, CLI 명령에 로컬·원격 선택이 있으면 `--local`을 붙입니다
(예: `pnpm supabase gen types --local`).

### 마이그레이션

명령은 모두 `apps/server`에서 실행합니다.

| 대상                 | 명령                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------- |
| 새 마이그레이션 파일 | `pnpm db:migrate new <이름>` → `supabase/migrations/<타임스탬프>_<이름>.sql`에 SQL 작성 |
| 로컬 스택            | `pnpm db:migrate` (이미 적용한 파일을 고쳤거나 브랜치를 바꿨다면 `pnpm db:reset`)       |
| 운영                 | `pnpm db:migrate:prod`                                                                |

- **`supabase db push`는 쓰지 않습니다.** `pnpm supabase db push`는 래퍼(`apps/server/scripts/stack.mjs`)가 막고, Claude Code 에서는
  `.claude/settings.json`의 `PreToolUse` 훅이 `supabase … db push`가 들어간 Bash 명령을 막습니다. 운영 적용은 `pnpm db:migrate:prod`로만 합니다.
  - 훅은 명령 문자열만 보므로, 이 문구가 들어간 heredoc·echo 도 막힙니다. 문서에 이 문구를 쓸 때는 셸 대신 편집기(Edit 도구)를 씁니다.
- `pnpm db:migrate:prod`(`apps/server/scripts/migrate-prod.mjs`)는 Management API 로 운영 적용 이력을 읽어 미적용 마이그레이션의 SQL 과
  확인 토큰을 출력하고, `deploy`를 입력해야 `supabase db push --linked`를 실행합니다. 적용 뒤 이력을 다시 읽어 모두 들어갔는지 확인합니다.
  - `--plan`: 확인만 합니다(쓰기 없음).
  - `--apply=<토큰>`: `--plan`으로 본 내용을 입력 없이 적용합니다. 토큰은 미적용 파일 이름·SQL 로 만들어서, 확인 뒤 대상이 바뀌면 맞지 않아
    적용되지 않습니다. 터미널 입력을 할 수 없는 에이전트는 `--plan` 결과를 사람에게 보여 승인받은 뒤 이것을 씁니다.
  - 원격에만 있는 이력이 있으면(브랜치가 뒤처졌거나 대시보드에서 직접 적용) 멈춥니다. `supabase migration repair` 같은 이력 정리는
    사람이 판단해 직접 합니다.
  - 메인 체크아웃에서만 됩니다(worktree 는 link 되어 있지 않다). `SUPABASE_ACCESS_TOKEN`은 셸 환경변수(direnv)를 쓰고, 없으면 레포 루트의
    `.envrc`에서 읽습니다.
- **배포 순서**: 운영 DB 에 마이그레이션을 먼저 적용한 뒤 그 마이그레이션을 쓰는 코드를 `main`에 push 합니다(Cloudflare Pages 가 `main` push 마다
  운영에 배포, [DEPLOY.md](../apps/web/docs/DEPLOY.md)). 그 사이 운영에는 이전 코드가 돌므로, 이 순서로는 컬럼·테이블 추가 같은 추가형 변경만 합니다. 삭제·이름 변경은 새 코드가
  배포된 뒤에 적용합니다.

## 9. 폰에서 접속 (Tailscale)

```bash
pnpm dev -- --tailscale
```

같은 tailnet 에 있는 폰에서 로컬 dev 서버를 HTTPS 로 엽니다. 폰과 개발 PC 가 다른 네트워크에 있어도 됩니다. hot reload·DB·Realtime·커서 릴레이가
개발 PC 브라우저와 같은 로컬 서버를 씁니다. 인터넷에는 공개되지 않고 웹은 같은 LAN 에도 열리지 않지만, tailnet
접근 규칙이 허용하는 기기는 모두 접속할 수 있습니다.

준비(한 번만):

1. 개발 PC 와 폰에 Tailscale 을 설치하고 같은 tailnet 에 로그인합니다.
2. [Tailscale 관리 콘솔의 DNS](https://login.tailscale.com/admin/dns)에서 MagicDNS 와 HTTPS Certificates 를 켭니다. 인증서를 발급하면 기기 이름과
   tailnet 이름이 공개 인증서 로그에 남습니다. serve 를 켜라는 주소가 출력되면 그 주소에서 켭니다.
3. [Access controls](https://login.tailscale.com/admin/acls/file)의 `tagOwners`에 `"tag:dev-phone": ["autogroup:admin"]`을 더하고,
   [Machines](https://login.tailscale.com/admin/machines)에서 폰에 이 태그를 붙입니다(`Edit ACL tags`). 태그가 없는 폰은 관리자 기기로 취급되어 운영
   서버의 모든 포트와 root SSH 까지 열리므로, 폰을 잃어버리거나 해킹당하면 서버를 통째로 빼앗길 수 있습니다. 개발 PC 에는 붙이지 않습니다.
4. 같은 Access controls 에서 폰 → 개발 PC 접속을 허용합니다. 허용 규칙이 없으면 개발 PC 에서는 열리는데 폰에서만 timeout 이 납니다. `acls` 배열에 아래
   항목을 더하면 메인의 포트만 열립니다(worktree 는 그 포트도 더합니다). 이 tailnet 의 정책은 doda 와 함께 쓰고 사본이 doda 레포의
   `apps/server/deploy/tailscale-acl.hujson`에 있으므로, 고치면 사본도 같이 고칩니다.

   ```json
   { "action": "accept", "src": ["tag:dev-phone"], "dst": ["<개발 PC 의 Tailscale IP>:443,13101,65321"] }
   ```

   태그가 붙은 폰은 사용자 소유로 보지 않아 `autogroup:member`·`autogroup:self` 규칙이 적용되지 않습니다. `tag:doda-ai` 서버에서 띄울 때는 §10 의 규칙을
   씁니다.

| 서비스       | 메인                               | worktree                           |
| ------------ | ---------------------------------- | ---------------------------------- |
| 웹           | `https://<기기>.<tailnet>.ts.net`  | 로컬 포트 + 10000                  |
| Supabase API | 65321                              | 로컬 포트 + 10000                  |
| 커서 릴레이  | 13101                              | 로컬 포트 + 10000                  |

- 개발 PC 에서도 표에 출력된 Tailscale 주소로 엽니다. localhost 와는 로그인 세션이 따로입니다.
- 회원 로그인은 QA 로그인(`/auth/qa-login?as=owner`)을 씁니다. **Google 로그인은 이 주소에서 되지 않습니다.** 로컬 GoTrue 의 콜백이
  `127.0.0.1`이라 폰으로 돌아오지 못합니다.
- `pnpm dev`를 끄면 Tailscale 에 연 주소도 닫힙니다. 개발 PC 가 잠자기에 들어가면 접속이 끊깁니다.
- 처음 실행할 때 주소를 열기 전에 HTTPS 인증서를 받습니다. `429 Too Many Requests`로 실패하면 이 주소를 연 탭을 모두 닫고 기다린 뒤 다시
  실행합니다. 계속 재시도하면 제한이 풀리지 않을 수 있습니다.
- 연 포트가 Access controls 에서 폰에 막혀 있으면 주소 표에 `⚠️  폰 접속` 줄이 나옵니다(`scripts/dev/phone-access.mjs`, doda 와 같은 파일). worktree 의
  포트는 규칙에 없으면 나옵니다.
- 구현은 `scripts/dev/tailscale.mjs`입니다.

## 10. 운영 서비스와 함께 쓰는 리눅스 서버에서 띄우기

katago-server 가 운영 중인 서버(`tag:doda-ai`)에서 개발 서버를 띄우고 폰으로 접속할 때의 절차입니다. **이 서버에서는 `pnpm dev`를 직접 부르지 않고
`scripts/dev/shared-host.sh`로만 띄웁니다.** 직접 부르면 스크립트가 멈춥니다.

운영 서비스를 지키는 방법:

- **합계 상한**: Next·릴레이·Docker 데몬·컨테이너를 모두 `devserver.slice` 하나에 넣어 메모리 6GB, CPU 6코어로 제한합니다. 넘치면 이 안의 프로세스만
  죽습니다. 서버 메모리는 약 30GB 이고 katago-server 의 상한이 24GB 라서, 늘리려면 katago-server 의 상한과 함께 따집니다.
- **스왑 0**: 개발 서버가 스왑을 채워 운영 서비스를 느리게 만들지 않게 합니다.
- **먼저 물러나기**: 가용 메모리가 12GB 보다 적으면 띄우지 않습니다. 도는 중에 6GB 아래로 내려가거나 호스트 스왑이 512MB 넘게 늘면 전부 내립니다.
- **한 번에 한 프로젝트만**: doda 와 slice·Docker 데몬·systemd 유닛 이름(`devserver`)을 함께 씁니다. 한 프로젝트가 떠 있으면 다른 프로젝트의
  `start`·`stop`은 어느 프로젝트가 떠 있는지 알려 주고 멈춥니다. 바꾸려면 떠 있는 쪽 레포에서 `stop`을 먼저 실행합니다. `exec`로 검사·설치는 할 수
  있지만 Supabase 스택을 띄우는 명령은 멈춥니다. 두 레포의 `shared-host.sh`는 위쪽 프로젝트 설정만 다르므로, 나머지를 고치면 같이 고칩니다.
- **검사가 먼저 죽기**: `exec`로 돌린 명령은 상한을 넘으면 개발 서버보다 먼저 죽습니다.
- **rootless Docker**: 컨테이너가 root 권한 없이 돌고, 공개 포트를 127.0.0.1 에만 엽니다. 일반 Docker 는 컨테이너가 상한 밖에 생기므로 쓰지 않습니다.

준비(한 번만):

1. 상한과 Docker 설정 파일을 만듭니다. Docker 설치보다 먼저 합니다.

   ```bash
   scripts/dev/shared-host.sh setup
   ```

2. [Docker apt 저장소](https://docs.docker.com/engine/install/ubuntu/#install-using-the-repository)를 등록하고 설치합니다. root 로 도는 Docker 는 뜨지 않게 먼저
   막습니다. `NEEDRESTART_MODE=l`은 apt 가 운영 서비스를 자동으로 재시작하지 않게 합니다.

   ```bash
   sudo systemctl mask docker.service docker.socket containerd.service
   sudo NEEDRESTART_MODE=l apt-get install docker-ce docker-ce-cli containerd.io docker-ce-rootless-extras uidmap slirp4netns
   export XDG_RUNTIME_DIR=/run/user/$(id -u)   # Tailscale SSH 접속에서는 비어 있을 수 있다
   dockerd-rootless-setuptool.sh install
   systemctl --user disable docker.service
   ```

   마지막 줄은 부팅할 때 Docker 가 저절로 뜨지 않게 합니다. `shared-host.sh start`가 필요할 때 띄웁니다.

3. sudo 없이 `tailscale serve`를 쓰게 합니다.

   ```bash
   sudo tailscale set --operator=$USER
   ```

4. 폰에 `tag:dev-phone`을 붙이고(§9), Tailscale Access controls 의 `acls`에 아래 항목을 더합니다(사본도 같이 고칩니다, §9). 같은 태그의 기기에 모두
   적용됩니다. doda 의 포트는 doda 레포의 `docs/SHARED_HOST.md`에 있습니다. 2222 는 폰에서 터미널로 접속할 때만 필요합니다(아래).

   ```json
   { "action": "accept", "src": ["tag:dev-phone"], "dst": ["tag:doda-ai:443,2222,13101,65321"] }
   ```

5. `.nvmrc`의 Node 를 설치하고, GitHub Packages 읽기 권한이 있는 `NPM_TOKEN`을 셸에 둔 뒤 의존성과 이미지를 받습니다.

   ```bash
   scripts/dev/shared-host.sh exec pnpm install
   export XDG_RUNTIME_DIR=/run/user/$(id -u)
   systemctl --user start docker.service
   scripts/dev/shared-host.sh exec pnpm --filter next-hansu-server db:images:pull
   ```

실행:

```bash
scripts/dev/shared-host.sh start    # SSH 가 끊겨도 계속 돈다
scripts/dev/shared-host.sh logs     # 폰으로 열 주소 확인
scripts/dev/shared-host.sh status
scripts/dev/shared-host.sh stop     # 다 쓰면 내린다. DB 볼륨은 남는다
```

- 이 서버에서는 worktree 스택·e2e·`next build`를 함께 돌리지 않습니다. 필요하면 `exec`로 상한 안에서 실행합니다.
- 처음 띄운 뒤 `ss -ltn`으로 3100·3101·55321~55324 가 `127.0.0.1`에만 열렸는지 확인합니다. Supabase CLI 는 `0.0.0.0`에 열린다고 안내하지만
  Docker 설정이 127.0.0.1 로 바꿉니다.

폰에서 터미널로 접속:

- Tailscale SSH(22)가 아니라 일반 OpenSSH(2222)로 접속합니다. Tailscale SSH 는 기기만 확인하므로 정책의 `ssh`에 `tag:dev-phone`을 넣지 않습니다.
- `/etc/ssh/sshd_config.d/`에 아래 설정을 두고 `sudo sshd -t && sudo systemctl daemon-reload && sudo systemctl restart ssh.socket ssh.service`로
  적용합니다. 비밀번호 로그인은 꺼 둡니다(`PasswordAuthentication no`).

  ```
  ListenAddress 0.0.0.0:22
  ListenAddress [::]:22
  ListenAddress <서버의 Tailscale IP>:2222
  PermitRootLogin no
  ```

- 폰의 SSH 앱에서 암호를 건 키를 만들고, 암호는 앱에 저장하지 않습니다. 공개키는 `~/.ssh/authorized_keys`에 `from="<폰의 Tailscale IP>"`를 앞에 붙여
  넣습니다.
