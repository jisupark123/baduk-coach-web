# 커서 릴레이 서버

방 참가자들의 마우스 커서를 실시간으로 중계하는 WebSocket 서버입니다(`apps/server/src`). 메시지 수가 많은 커서만 이 서버로 보내고,
DB·인증·접속자(Presence)·수순은 그대로 Supabase 입니다.

- 커서는 **유실을 허용**하는 레이어입니다. 서버에는 저장소도 상태 복구도 없습니다. 서버가 죽거나 연결이 끊기면 웹이 Supabase Realtime
  broadcast 로 되돌아갑니다(웹의 책임).
- 운영은 OCI VM(메모리 1GB, CPU 1/8 코어 버스트) 한 대에서 Caddy 뒤에 붙어 돕니다. 인프라·배포는 [`../deploy/docs/README.md`](../deploy/docs/README.md).
- 와이어 프로토콜(프레임 타입·종료 코드·크기 제한 등)의 정본은 웹과 공유하는 계약 패키지 `@next-hansu/contracts`
  ([`packages/contracts`](../../../packages/contracts/README.md))입니다. 바꾸면 웹 코드와 함께 바꿉니다.

## 1. 프로토콜

WebSocket, 경로 `/cursor`, 텍스트 프레임 하나에 JSON 객체 하나.

클라이언트 → 서버:

| 프레임                                         | 설명                                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `{"t":"join","room":"<방 uuid>","token":"<access token>"}` | 연결 후 첫 프레임. 5초 안에 와야 한다                                          |
| `{"t":"msg","e":"<이벤트 이름>","p":<임의 JSON>}` | ready 이후. 같은 방의 다른 연결에 그대로 전달된다. 서버는 `p`를 해석하지 않는다          |
| `{"t":"ping"}`                                 | 생존 확인. 서버는 즉시 `{"t":"pong"}`으로 답한다(join 전에도)                             |

서버 → 클라이언트:

| 프레임                              | 설명                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `{"t":"ready","peers":[...]}`       | 인증·멤버 확인 통과. `peers`는 같은 방에 지금 붙어 있는 **다른 사용자**의 user id(중복 제거, 자신 제외) |
| `{"t":"peers","ids":[...]}`         | 방의 사용자 구성이 바뀌어 받는 연결의 목록이 달라졌을 때만 보낸다. 정의는 `peers`와 같다               |
| `{"t":"msg","e":...,"p":...}`       | 같은 방의 다른 연결이 보낸 프레임 그대로(바이트 단위로 같다)                                            |
| `{"t":"pong"}`                      |                                                                                                        |

종료 코드:

| 코드   | 뜻                                                                             | close reason(참고용, 계약 아님)                                   |
| ------ | ------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `1001` | 서버 종료 중(재배포 등)                                                        | `server_shutdown`                                                 |
| `1009` | 프레임 크기 초과(msg 2048바이트, 그 밖의 프레임 8192바이트)                      | msg 는 `msg_too_big`, 그 밖은 ws 라이브러리가 정한다              |
| `1013` | 일시적으로 확인 불가(Supabase 장애·타임아웃). 나중에 다시 시도                   | `unavailable`                                                     |
| `4400` | 프로토콜 위반                                                                  | `bad_frame:<json\|not_object\|type\|event\|room\|token>`, `msg_before_ready`, `duplicate_join`, `binary_frame` |
| `4401` | 인증 실패·토큰 만료                                                            | `unauthorized`                                                    |
| `4403` | 방 멤버가 아님                                                                 | `not_member`                                                      |
| `4408` | join 시간 초과                                                                 | `join_timeout`                                                    |
| `4429` | 연결 수 초과                                                                   | `server_full`, `room_full`, `user_limit`                          |

이 밖에 ws 라이브러리가 쓰는 표준 코드(잘못된 UTF-8 `1007` 등)와, 응답 없는 연결을 끊을 때의 비정상 종료(`1006`)가 있습니다.

### 형식 규칙

- JSON 객체가 아니거나 `t`가 위 셋이 아니면 `4400`. 바이너리 프레임도 `4400`.
- `join`: `room`은 UUID 형식(대소문자 무관, 서버가 소문자로 맞춘다), `token`은 빈 문자열이 아닌 문자열. 두 번째 join 은 `4400`.
- `msg`: `e`는 `^[a-z_]{1,32}$`. `p`는 없어도 된다(있으면 그대로 전달). 그 밖의 키는 검사하지 않고 그대로 전달된다.
- ready 전(join 전·인증 중)의 `msg`는 `4400`.
- 중복 키는 `JSON.parse`처럼 마지막 값으로 판단한다.

### 제한

| 항목                     | 값                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------ |
| 프레임 크기              | msg 2048바이트, 그 밖의 프레임(join 등) 8192바이트. 넘으면 `1009`. join 에는 access token 이 실려 Google 로그인 사용자는 user_metadata(이름·아바타 URL) 때문에 1.5KB 를 넘기 쉬우므로 상한을 따로 둔다 |
| msg 레이트 리밋          | 연결당 토큰 버킷(크기 80, 초당 80 보충). 넘는 msg 는 **조용히 버린다**(연결 유지). ping 은 세지 않는다 |
| 방당 연결                | 16. 넘으면 `4429`                                                                    |
| 방 안의 같은 사용자 연결 | 4. 넘으면 `4429`                                                                     |
| 서버 전체 연결           | `MAX_CONNECTIONS`(기본 2000, join 전 연결 포함). 넘으면 업그레이드 직후 `4429`        |
| 느린 수신자              | 수신자의 송신 대기(`bufferedAmount`)가 64KB 를 넘으면 그 수신자에게는 msg 를 건너뛴다 |

## 2. 인증·멤버 확인

서버에는 비밀 키가 없습니다. 공개 키(publishable)와 **사용자의 토큰**으로만 Supabase 를 부릅니다(`src/supabase.ts`).

1. join 의 `room`이 UUID 형식인지 먼저 검사합니다(URL 에 넣기 전에 — 쿼리 인젝션 방지).
2. 방에 빈자리가 없으면 Supabase 를 부르지 않고 `4429`.
3. 누구인지: `GET {SUPABASE_URL}/auth/v1/user` (`apikey: <publishable>`, `Authorization: Bearer <token>`). 200 이면 응답의 `id`가 user id,
   401·403 이면 `4401`.
4. 멤버인지: `GET {SUPABASE_URL}/rest/v1/room_members?select=user_id&room_id=eq.<room>&user_id=eq.<uid>&limit=1`을 같은 토큰으로.
   `room_members`의 RLS "멤버 목록 조회"(`private.is_room_member`, `supabase/migrations/20260821154655_rooms_members_invites.sql`)가 방
   멤버에게만 그 방의 행을 보여 주므로 행이 오면 멤버, 빈 배열이면 `4403`. 401·403 이면 `4401`.
5. 각 호출은 5초 제한(본문 읽기 포함). 네트워크 오류·타임아웃·5xx·예상 밖 응답이면 새 join 은 **`1013`으로 거절**합니다(fail-closed).

재확인: ready 를 받은 연결마다 `RECHECK_INTERVAL_MS`(기본 60초, ±20% 지터) 주기로 4번을 다시 부릅니다.

- 멤버가 아니게 됨 → `4403`, 401·403(토큰 만료 등) → `4401`.
- Supabase 장애 → **연결을 유지**하고 다음 주기에 다시 확인합니다(fail-open).
- 서버는 join 때 받은 토큰을 그대로 씁니다. 토큰이 만료되면 다음 재확인에서 `4401`로 닫히므로(만료 뒤 최대 약 72초), 웹은 새 토큰으로 다시
  연결합니다.

토큰은 헤더로만 보내고 어떤 로그에도 남기지 않습니다.

## 3. HTTP·운영

- `GET /healthz` → 200 `{"ok":true,"version":"<git 짧은 해시>","connections":<열린 연결 수>,"rooms":<방 수>}`. `HEAD`도 된다. 그 밖의 경로는 404.
- WebSocket 업그레이드는 `/cursor`만(쿼리는 무시). 다른 경로는 404, `Origin`이 `ALLOWED_ORIGINS`에 없거나 없으면 403, 종료 중이면 503 으로
  업그레이드 전에 거절합니다.
- `permessage-deflate`는 끕니다(메시지가 작고 CPU 가 아깝다).
- 생존 관리: 30초마다 서버가 ws ping 을 보내고, 다음 주기까지 pong 이 없으면 끊습니다.
- 종료: `SIGTERM`·`SIGINT`를 받으면 새 연결을 막고 모든 소켓을 `1001`로 닫은 뒤 최대 1초 기다려 끝납니다. 두 번째 신호는 바로 끝냅니다.
- 로그(stdout, 한 줄): `INFO listening`, `INFO ready`(연결 통과), `INFO close`(누가·코드·사유), `WARN origin_rejected`, `WARN auth_unavailable`,
  `WARN recheck_unavailable`, `INFO ping_timeout`, `INFO shutdown`. msg 마다 찍지 않습니다. 운영에서는 journal 이 시각을 붙입니다.

### 환경변수

| 변수                       | 필수 | 기본값      | 설명                                                    |
| -------------------------- | ---- | ----------- | ------------------------------------------------------- |
| `HOST`                     |      | `127.0.0.1` | 바인딩 주소(TLS 는 앞단 Caddy 가 종단한다)              |
| `PORT`                     |      | `8080`      |                                                         |
| `SUPABASE_URL`             | ✓    |             | 예: `https://xxxx.supabase.co`                          |
| `SUPABASE_PUBLISHABLE_KEY` | ✓    |             | 웹이 브라우저에 내보내는 공개 키. secret 키를 넣지 않는다 |
| `ALLOWED_ORIGINS`          | ✓    |             | 쉼표 구분 origin 목록. 경로·끝 슬래시를 붙이면 시작하지 않는다 |
| `MAX_CONNECTIONS`          |      | `2000`      | 서버 전체 연결 상한(join 전 연결 포함)                   |
| `RECHECK_INTERVAL_MS`      |      | `60000`     | 멤버 재확인 주기                                         |

필수값이 없거나 형식이 틀리면 `ERROR config ...`를 출력하고 종료 코드 1 로 끝납니다. 로컬 개발에서는 레포 루트의 `pnpm dev`가 이 체크아웃의
스택 값을 넘깁니다(레포 루트 `docs/LOCAL_DEV.md` §4 릴레이).

## 4. 코드 구조

| 파일                 | 역할                                                                            |
| -------------------- | ------------------------------------------------------------------------------- |
| `src/limits.ts`      | 서버만 쓰는 운영 한도(방당 연결 수·느린 수신자). 프로토콜 계약은 `@next-hansu/contracts` |
| `src/frame.ts`       | 클라이언트 프레임 파싱·검증, 서버 프레임 직렬화(순수)                           |
| `src/rooms.ts`       | 방 상태·peers 계산·연결 수 제한(순수)                                           |
| `src/rate-limit.ts`  | 토큰 버킷(순수)                                                                 |
| `src/config.ts`      | 환경변수 → 설정(순수)                                                           |
| `src/supabase.ts`    | Supabase 인증·멤버 확인(fetch)                                                  |
| `src/relay.ts`       | HTTP·WebSocket 배선, 연결 상태 전이, 재확인·ping·종료                          |
| `src/main.ts`        | 진입점(설정 읽기·listen·신호)                                                   |
| `src/build-info.ts`  | 빌드 버전(번들 때 git 짧은 해시가 들어간다)                                     |

- 메시지 경로는 CPU 를 아끼도록 짧게 둡니다: JSON 파싱 한 번으로 형식만 확인하고, 받은 프레임 Buffer 를 재직렬화 없이 각 수신자에게 텍스트
  프레임으로 보냅니다.
- 테스트: 순수 로직은 `src/*.spec.ts`, 서버 전체는 `test/relay.spec.ts`(임시 포트 + 가짜 Supabase HTTP 서버 `test/support/fake-supabase.ts` +
  ws 클라이언트). `pnpm test`가 스크립트 스펙(`node --test`)과 함께 돌립니다.

## 5. 빌드·실행

| 명령             | 동작                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| `pnpm build`     | `scripts/build.mjs`(esbuild) → `dist/server.mjs` 단일 파일. 의존성(ws)·계약 패키지까지 넣는다. 버전은 git 짧은 해시(apps/server·packages/contracts 에 커밋하지 않은 변경이 있으면 `-dirty`) |
| `pnpm dev`       | 스택을 띄운 뒤 `tsx watch`로 릴레이를 띄운다(소스가 바뀌면 다시 시작). 버전은 `dev`                         |
| `pnpm dev:relay` | 스택이 떠 있을 때 릴레이만 띄운다. 레포 루트의 `pnpm dev`가 웹과 함께 이것을 부른다                         |

- VM 에서는 `npm install` 없이 `node /opt/next-hansu-relay/server.mjs`로만 돕니다. 네이티브 모듈이나 외부 파일이 필요한 의존성을 더하지 않습니다.
  계약 패키지 `@next-hansu/contracts`는 TS 소스를 그대로 내보내므로 번들에 함께 들어갑니다(따로 빌드하지 않는다).
  ws 의 선택적 네이티브 가속 모듈(`bufferutil`·`utf-8-validate`)은 번들에 넣지 않고, 없으면 ws 가 순수 JS 로 돕니다.
- 배포는 `deploy/deploy.sh`가 `pnpm --filter next-hansu-server build`로 만든 파일을 올리고 `/healthz`로 확인합니다
  ([`../deploy/docs/operations.md`](../deploy/docs/operations.md)).

## 6. 알려진 한계

- 서버는 `p`를 해석하지 않으므로 msg 안의 보낸 사람 정보는 클라이언트가 넣은 값 그대로입니다. 같은 방 멤버는 다른 멤버를 흉내 낸 커서를
  보낼 수 있습니다(방 밖으로는 새지 않는다).
- 연결이 서버 쪽에서 닫혀도(`4403` 등) Supabase Realtime 쪽 상태와는 별개입니다. 웹이 종료 코드에 맞춰 처리합니다.
- 서버가 하나라 무중단 재배포가 없습니다. 재배포 동안(1~2초) 연결이 `1001`로 닫히고 웹이 다시 붙거나 Supabase 로 되돌아갑니다.
