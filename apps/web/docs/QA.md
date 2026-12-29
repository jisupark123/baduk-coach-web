# QA · e2e

> **묻는 것:** 복기방의 필수 흐름(방 만들기 → 착수·수순 이동 → 초대·승인 → 실시간 동기화)이 **끝까지 이어지는가**.

로컬 스택(레포 루트의 `pnpm dev`, [LOCAL_DEV.md](../../../docs/LOCAL_DEV.md))에서 사람·브라우저 자동화 에이전트·Playwright 가 같은 방법으로 로그인하고,
필수 흐름은 Playwright 시나리오(`e2e/`)로 다시 돌린다.

## 1. QA 로그인

로컬 스택은 Google 로그인이 없으면 게스트만 되고, 게스트는 방을 만들 수 없습니다([LOCAL_DEV.md](../../../docs/LOCAL_DEV.md) §5). QA 로그인은 Google 없이
**방을 만들 수 있는 정식 회원**으로 로그인합니다.

```
http://localhost:<웹 포트>/auth/qa-login?as=<이름>&next=<경로>
```

| 쿼리   | 기본값  | 규칙                                                                                                       |
| ------ | ------- | ---------------------------------------------------------------------------------------------------------- |
| `as`   | `owner` | 소문자·숫자·하이픈 1~32자. 어기면 오류 안내                                                                |
| `next` | `/`     | 로그인 뒤 돌아갈 경로. 우리 사이트의 경로일 때만 쓰고 아니면 홈으로 간다(`src/features/auth/safe-next.ts`) |

- 계정은 `qa-<이름>@next-hansu.test`, 닉네임은 `QA <이름>`입니다. 처음 쓰는 이름이면 가입부터 하고(가입 메타데이터 `name` →
  `handle_new_user` 트리거가 닉네임으로 옮긴다), 있으면 로그인만 합니다. 비밀번호는 고정값입니다(`src/features/auth/qa-login.ts`).
- 이미 다른 계정(게스트 포함)으로 로그인돼 있어도 그 브라우저의 세션을 QA 계정으로 바꿉니다.
- 웹 포트는 `pnpm dev`의 주소 표에 `QA 로그인` 줄로 나옵니다(메인 3100, worktree 는 slot 별).
- 로그인 페이지(`/login`)에도 아래 차단 조건을 만족할 때만 `테스트 계정으로 로그인 (QA)`(`as=owner`)과 `관리자로 로그인 (QA)`(`as=admin`) 버튼이 보입니다. 두 버튼 모두 로그인 페이지의 `next`를 그대로 넘깁니다. `admin` 계정은 DB 를 새로 만들 때 관리자 역할까지 들어갑니다(아래).

쓰는 방법:

| 누가                     | 방법                                                                                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 사람                     | 주소창에 `http://localhost:3100/auth/qa-login` → 관리 화면(`/admin/rooms`)에서 `복기 도구 시작하기`. 관리 화면은 관리자 역할이 있어야 열린다(아래). 두 번째 사람은 다른 브라우저(시크릿 창)에서 `?as=member` |
| 브라우저 자동화 에이전트 | 같은 주소로 이동한다. 초대 링크로 들어갈 참가자는 `?as=<이름>&next=/invite?token=<토큰>`으로 바로 입장 요청까지 간다                                                                                         |
| Playwright               | `e2e/support/auth.ts`의 `qaLogin(page, name, next)` — 같은 주소를 연다                                                                                                                                       |

관리자는 `?as=admin`으로 로그인합니다. 로컬 DB 를 새로 만들 때(첫 `pnpm db:start`, `pnpm db:reset`) `apps/server/supabase/seed.sql`이 이 계정과 관리자 역할을 넣습니다. e2e 는 `owner`를 일반 회원으로 보므로 `owner`에는 관리자 역할을 주지 않습니다.

seed 가 생기기 전에 만든 DB 이거나 역할이 빠졌으면, `?as=admin`으로 한 번 로그인한 뒤 로컬 DB(Supabase Studio 의 SQL Editor)에서 줍니다. 관리자 역할은 화면으로 줄 수 없습니다.

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'qa-admin@next-hansu.test'
on conflict do nothing;
```

### 차단

둘 다 만족할 때만 열리고, 아니면 404 입니다(`src/app/auth/qa-login/page.tsx`). 고정 비밀번호는 운영 빌드의 코드에도 담기므로, 운영 Supabase 에 QA 계정을 만들지 않습니다.

1. 서버 환경변수 `QA_LOGIN=1` — 레포 루트의 `pnpm dev`(`scripts/dev/dev.mjs`)가 로컬 스택용 `next dev`에만 넘깁니다. `pnpm dev:remote`·운영에는 없습니다.
2. `NEXT_PUBLIC_SUPABASE_URL` 호스트가 `127.0.0.1`·`localhost`·`*.ts.net`(`pnpm dev -- --tailscale`이 tailnet 에 연 로컬 스택) — 1번이 잘못 켜져도 운영 Supabase 에 QA 계정을 만들지 않습니다.

예전에 띄운 서버(QA 로그인을 넣기 전)나 `pnpm dev:remote`에서는 404 가 납니다. 레포 루트에서 `pnpm dev`로 다시 띄웁니다.

## 2. e2e 실행

```bash
pnpm test:e2e                                  # 전체
pnpm test:e2e e2e/invite.e2e.ts                # 파일 하나
pnpm test:e2e --headed                         # 브라우저를 띄워 본다
pnpm test:e2e --debug                          # 한 단계씩 실행(Inspector)
```

- 준비물은 Docker(로컬 스택)와 **설치된 Chrome**입니다(`channel: 'chrome'`). Playwright 브라우저는 내려받지 않습니다.
- Chrome 을 설치하지 않는 머신(창 없는 서버 등)에서는 `pnpm exec playwright install --only-shell chromium`으로 창 없는 Chromium 을 받고
  `E2E_BROWSER=chromium pnpm test:e2e`로 돌립니다. Playwright 버전이 바뀌면 다시 받습니다. mp4(H.264) 영상은 재생되지 않을 수 있습니다.
- 웹 서버는 레포 루트의 `pnpm dev`입니다. 이 체크아웃의 웹 포트에 서버가 떠 있으면 그대로 쓰고, 없으면 Playwright 가 레포 루트에서 `pnpm dev`를 띄웁니다
  (스택이 내려가 있으면 띄우는 데 몇 분 걸릴 수 있습니다). 주소는 레포 루트의 `scripts/dev/worktree-info.mjs`에서 얻으므로 worktree 에서도 그대로 돕니다.
- 결과는 `e2e/.results/`(gitignore)에 남습니다 — `report/`(HTML, `pnpm exec playwright show-report e2e/.results/report`),
  실패한 시나리오의 `artifacts/`(스크린샷·trace, `pnpm exec playwright show-trace <trace.zip>`), `.auth/owner.json`(방장 세션).
- `pnpm test`(Vitest)·`pnpm check`은 시나리오를 돌리지 않습니다.

### DB 테스트 (pgTAP)

`apps/server`에서 실행합니다.

```bash
pnpm test:db                                   # supabase/tests/database/*.test.sql
```

- 화면으로 만들기 어려운 경계(시간 경계·권한·cascade·한도)는 SQL 로 직접 판정합니다. 이 체크아웃의 로컬 스택(`apps/server`의 `pnpm db:start`)에 붙고,
  파일마다 트랜잭션 안에서 돌고 롤백하므로 개발 DB 에 데이터를 남기지 않습니다.
- 처음 실행할 때 Supabase CLI 가 `supabase/pg_prove` 이미지를 받습니다. 이 이미지는 이미지 장부([LOCAL_DEV.md](../../../docs/LOCAL_DEV.md) §4)에 들어가지 않습니다.

| 파일                                                                   | 판정                                                                                                                                                                                |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/server/supabase/tests/database/room_idle_cleanup.test.sql`       | 방치된 방 정리 — 활동 신호 기록(방 생성·멤버·viewer·게스트, throttle, 비멤버 거부), 10분 경계, 활동 행 없는 방, cascade, 한도, 권한, cron 예약                                      |
| `apps/server/supabase/tests/database/room_member_expiry.test.sql`      | 떠난 참가자 정리 — 멤버 활동 기록(입장·신호·throttle·비멤버), 5분 경계, 방장 넘기기(접속 중·editor·입장 순, 넘길 사람 없음), 재입장 요청 자격·승인, 권한, cron 예약                 |
| `apps/server/supabase/tests/database/reports.test.sql`                 | 기보 리포트 — 공개한 것만 보인다(비로그인·회원), 관리자만 쓰고 고치고 지운다, 임시저장은 관리자만 보고 게시해야 공개본이 된다                                                                                                        |
| `apps/server/supabase/tests/database/user_roles.test.sql`              | 회원 역할 — 본인 역할만 보인다, 스스로 관리자가 될 수 없다, 관리자만 모든 방의 목록을 보고 지운다, 관리자에게도 멤버가 아닌 방의 내용은 열리지 않는다                               |
| `apps/server/supabase/tests/database/consult_requests.test.sql`        | 상담 신청 — 방문자는 넣기만 하고, 관리자만 읽고 지운다                                                                                                                              |
| `apps/server/supabase/tests/database/lesson_requests.test.sql`         | 수업 변경·취소·환불 요청 — 방문자는 넣기만 하고, 관리자만 읽고 지운다                                                                                                               |
| `apps/server/supabase/tests/database/analytics_events.test.sql`        | 방문 기록 — 방문자는 넣기만 하고 아무도 API 로 읽지 못한다, 다시 보낸 기록은 한 번만 남는다, 1년이 되면 지운다                                                                      |
| `apps/server/supabase/tests/database/analytics_daily_summary.test.sql` | 하루 요약 — 그날의 운영 손님만 센다(관리자와 시험 기록은 뺀다), 들어온 곳을 가르고 곳마다 신청 수를 붙인다, 넣은 값이 Slack 의 명령으로 읽히지 않는다, 웹훅 주소가 있을 때만 보낸다 |
| `apps/server/supabase/tests/database/report_launch_alerts.test.sql`    | 출시 알림 신청 — 방문자는 번호를 남기기만 하고 읽지 못한다, 신청마다 기보가 남는다, 기간이 지나면 지운다                                                                            |
| `apps/server/supabase/tests/database/slack_notices.test.sql`           | Slack 알림 — 손님의 신청만 알린다, 이름·전화번호·사유·기보가 나가지 않는다, 알림이 실패해도 신청은 남는다                                                                           |
| `apps/server/supabase/tests/database/sgf_load.test.sql`                | SGF 적재 — 수순이 통째로 바뀌고 재생 위치가 마지막 수에 놓인다, 방장만 적재한다, 같은 요청을 두 번 적재하지 않는다                                                                  |
| `apps/server/supabase/tests/database/user_board_preferences.test.sql`  | 반상 표시 설정 — 바꾸지 않은 항목은 꺼진 값이다, 본인 설정만 보고 쓴다                                                                                                              |

## 3. 시나리오

| #   | 시나리오                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 파일                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| 1   | QA 로그인 → 관리 화면에서 복기실 만들기 → 방 화면 진입(초대 링크)                                                                                                                                                                                                                                                                                                                                                                                              | `e2e/room-basics.e2e.ts`     |
| 2   | 방장 착수 → 수순이 는다, 둔 자리에는 다시 못 둔다, 처음·이전·다음·끝 이동, 새로고침해도 재생 위치 유지                                                                                                                                                                                                                                                                                                                                                         | `e2e/room-basics.e2e.ts`     |
| 3   | 초대 링크 복사 → 새 브라우저에서 게스트로 참여 → 승인 대기 → 방장 승인 → 참가자 입장. 기다리는 동안 방이 사라지면 종료 안내로 바뀐다                                                                                                                                                                                                                                                                                                                           | `e2e/invite.e2e.ts`          |
| 4   | 방장의 착수·수순 이동이 참가자 화면에 반영, 참가자의 이동도 방장에게 반영                                                                                                                                                                                                                                                                                                                                                                                      | `e2e/realtime.e2e.ts`        |
| 5   | 보기 전용: 판 클릭이 수순 넘기기가 되고 참가자에게 배지, 그 위에서 놓아보기 가능(그동안 보기 전용 버튼 비활성). 놓아보기: 전원이 분기로 들어가고 끝내면 원본 수순 그대로                                                                                                                                                                                                                                                                                       | `e2e/board-mode.e2e.ts`      |
| 6   | 방치된 방 정리: 방 화면이 활동 신호를 보낸다, 열어 둔 방은 정리되지 않는다, 모두 탭을 닫고 10분이 지나면 정리돼 다시 열면 종료 안내, 열어 둔 탭도 방이 정리되면 종료 안내로 바뀐다. 시간 경과는 DB 에서 활동 시각을 돌려 흉내 낸다(`e2e/support/db.ts`)                                                                                                                                                                                                        | `e2e/room-cleanup.e2e.ts`    |
| 7   | 떠난 참가자 정리: 탭을 닫아도 5분 안에는 멤버로 남아 승인 없이 돌아온다, 5분이 지나면 방에서 빠지고 재입장 요청 → 방장 승인으로 돌아온다, 열어 둔 탭도 내보내지면 재입장 안내로 바뀐다, 방장의 신호가 5분 넘게 끊기면 남은 참가자가 방장이 된다. 시간 경과는 DB 에서 멤버 활동 시각을 돌려 흉내 낸다                                                                                                                                                           | `e2e/member-expiry.e2e.ts`   |
| 8   | 커서 통로: 두 브라우저가 같은 방에서 릴레이에 붙으면 방장의 커서가 **릴레이 소켓**으로 나가 참가자 화면에서 움직인다. 릴레이 프로세스를 죽이면 **Supabase Realtime 소켓**으로 넘어가 계속 보이고, 다시 띄우면(재연결 백오프 뒤) 다시 릴레이로 나간다. 릴레이를 SIGSTOP 으로 멈추면(TCP 는 살아 있다) ping 타임아웃으로 11초 안에 Supabase 로 넘어가고, 되살리면 릴레이로 돌아온다. 전환 · 복구 시간을 로그(`[cursor-relay]`)와 리포트 annotation 에 남긴다(§6) | `e2e/cursor-relay.e2e.ts`    |
| 9   | 기보 리포트 샘플: 관리자가 SGF 로 만들고 장면·참고도·글을 채우면 자동으로 임시저장된다 → 초안은 방문자에게 없는 페이지로 보인다 → 게시하면 홈에서 골라 미리 보고 전체를 연다 → 공개 중에 고친 내용은 다시 게시해야 보인다, 다른 탭에서 먼저 저장하면 멈춘다 → 초안으로 돌리면 사라진다 → 삭제                                                                                                                                                                                                                                                                    | `e2e/reports.e2e.ts`         |
| 10  | 관리 메뉴: 일반 회원에게는 관리 버튼이 없고 `/admin`은 없는 페이지로 보이며, 비로그인은 로그인 화면. 관리자는 홈의 관리 버튼으로 들어가 다른 사람의 복기방을 목록에서 보고 지운다(방 안에는 못 들어간다)                                                                                                                                                                                                                                                       | `e2e/admin.e2e.ts`           |
| 11  | 상담 신청: 방문자가 홈에서 신청한다(전화번호가 틀리면 보내지 않고 적은 내용이 남는다) → 관리자가 목록에서 보고 지운다                                                                                                                                                                                                                                                                                                                                          | `e2e/consults.e2e.ts`        |
| 12  | 수업 요청: 방문자가 수업 안내 페이지에서 환불을 요청한다(전화번호가 틀리면 보내지 않고 적은 내용이 남는다) → 관리자가 목록에서 보고 지운다                                                                                                                                                                                                                                                                                                                     | `e2e/lesson-requests.e2e.ts` |
| 13  | 방문 기록: 방문자가 홈에서 질문을 펼치고 수업 안내 페이지로 옮겨 가면 유입 경로·화면·행동이 한 방문으로 DB 에 남는다, 초대 주소의 토큰은 남지 않는다                                                                                                                                                                                                                                                                                                           | `e2e/analytics.e2e.ts`       |
| 14  | 출시 알림: 방문자가 기보 리포트 신청 창에서 기보를 올리고 번호를 남기면(전화번호가 틀리면 남지 않는다) 번호·상품·기보가 DB 에 한 줄로 저장된다                                                                                                                                                                                                                                                                                                                 | `e2e/launch-alert.e2e.ts`    |
| 15  | 로그인 취소: 초대 링크에서 게스트로 기다리다 구글 로그인을 취소하면 로그인 화면에 오류가 보이고, 초대 화면으로 돌아가면 게스트 요청이 그대로 있다. 구글에서 돌아오는 주소를 직접 열어 흉내 낸다                                                                                                                                                                                                                                                                | `e2e/login.e2e.ts`           |

미포함(수동 확인):

- SGF 업로드·업로드 승인, 수순 중간 착수(잘라내기 확인창)
- 방장 위임·추방·제어권 잠금·방 나가기(마지막 사람이 나가면 방 자동 삭제), 내 표시 이름 변경
- 입장 거부, 정원(5명) 초과
- 커서 통로 중 상대 한 명만 릴레이에 못 붙은 경우(Supabase 로 보내는지), 릴레이 서버의 인증 · 멤버 확인 거절(`4401` · `4403`) — 서버 테스트(`apps/server/test/relay.spec.ts`)와
  웹 단위 테스트(`cursor-failover.spec.ts` · `cursor-relay.spec.ts`)가 본다
- 참가자 접속 표시(Presence), 오프라인·재연결 배너
- 실제 Google 로그인(외부 서비스), 게스트 → 회원 전환
- 돌·표식이 맞게 그려졌는지(canvas 그림) — 판정은 수순 표시로만 한다(§4)
- 모바일 세로 레이아웃·터치

## 4. 구조

| 위치                      | 역할                                                                                                                                                                                                                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `playwright.config.ts`    | 설정 — `*.e2e.ts`, 워커 1, 설치된 Chrome, ko-KR, 실패 시 trace·스크린샷, `webServer: pnpm dev`(재사용)                                                                                                                                                         |
| `e2e/support/auth.ts`     | `qaLogin` — QA 로그인 주소를 연다. `qaLoginAsAdmin` — QA 계정 `admin`으로 로그인하고 관리자 역할을 준다. `withAdminRole` — 잠깐만 관리자 역할을 준다(방장이 방을 만들 때)                                                                                      |
| `e2e/support/fixtures.ts` | `test`·`expect`. 기본 `page`는 방장(워커당 한 번 로그인한 세션), `room`(새 방), `newVisitor`(로그인 안 한 새 컨텍스트), `admitMember`(QA 계정을 초대·승인해 들인 참가자)                                                                                       |
| `e2e/support/room.ts`     | 방 만들기, 초대 링크 복사(클립보드), 승인 대기·승인·입장 확인, 상태 화면(`statusScreen`)                                                                                                                                                                       |
| `e2e/support/db.ts`       | 로컬 DB 에 postgres 로 SQL 실행(`docker exec … psql`) — 활동 시각 돌리기·방 정리·멤버 정리 한 번 돌리기·방 존재·멤버 수 확인. 화면으로 만들 수 없는 것(시간 경과·관리자 역할)에만 쓴다                                                                         |
| `e2e/support/cursor.ts`   | 커서 통로 판정 — 방장이 보낸 커서 메시지가 어느 소켓(릴레이 `/cursor` · Supabase `/realtime/v1/websocket`)으로 나갔는지 모으고(`watchSentCursors`), 마우스를 움직여 통로가 바뀔 때까지 기다리고(`moveUntilRoute`), 상대 화면 커서 위치 판정(`expectCursorVia`) |
| `e2e/support/relay.ts`    | `pnpm dev`가 띄운 릴레이 죽이기(SIGKILL) · 멈추기(SIGSTOP/SIGCONT) · 다시 띄우기(dev.mjs 에 SIGUSR2). fixture `relay`가 테스트 뒤 되살린다(§6)                                                                                                                 |
| `e2e/support/board.ts`    | 반상 교차점 클릭(`clickPoint`), 수순 표시 판정(`expectSequence`), 수순 이동 버튼, 판 모드 표시(`boardMode`)·놓아보기 켜고 끄기(`setVariation`)                                                                                                                 |
| `e2e/*.e2e.ts`            | 시나리오. 첫 줄 주석에 판정하는 것과 §3 번호를 적는다                                                                                                                                                                                                          |

설계 기준:

- **디자인·문구에 기대지 않는다**: 문구나 모양만 바꿔도 깨지는 시나리오는 추가하지 않는다. 안내 문구가 보이는지는 판정하지 않고, 화면이 바뀌었는지·
  데이터가 바뀌었는지를 판정한다.
- **선택자**: `data-testid`로 찾는다(`getByTestId`). 없으면 앱 요소에 붙인다. 버튼 이름·제목·안내 문구(`getByText`·`getByLabel`·`getByRole`의 `name`),
  클래스 이름, DOM 구조로 찾지 않는다. 링크는 주소(`a[href="/admin"]`)로, 켜짐·선택은 상태 속성(`aria-pressed`·`data-published` 등)으로 본다.
  시나리오가 직접 넣은 값(리포트 제목·설명, QA 계정 닉네임)만 글자로 찾아도 된다.
- **상태 화면**: 종료·재입장·승인 대기 안내는 `statusScreen`(`e2e/support/room.ts`)으로 찾는다. 화면이 바뀌는 동안 숨은 사본이 함께 있을 수 있어,
  보이는 것만 고른다.
- **반상**: canvas 라 교차점마다 요소가 없다. `clickPoint`가 `@dodagames/go` CanvasBoard 와 같은 식(여백 `폭 × 0.7 / 줄 수`)으로
  자리를 계산해 누른다. 시나리오는 9줄 판을 쓴다(칸이 커서 빗나가지 않는다). 돌이 놓였는지는 canvas 를 읽지 않고 수순 표시로 판정한다.
- **시작 상태**: 시나리오마다 새 방을 만든다. 이전 시나리오가 남긴 상태에 기대지 않는다.
- **기다림**: 정해진 시간만큼 기다리지 않는다(`waitForTimeout` 금지). 화면이 바뀌는 것을 `expect`로 기다린다.
  승인 대기 화면은 3초마다 폴링하므로 입장 확인은 15초까지 기다린다.

## 5. 주의점

- **테스트 데이터는 이 체크아웃의 로컬 개발 DB 에 쌓입니다.** 실행마다 새 방이 생깁니다. 방은 아무도 열어 두지 않은 지 10분이 지나면
  pg_cron 이 지웁니다(시나리오 6과 같은 정리). QA 계정(`qa-owner`·`qa-member`·`qa-admin`)과 게스트 익명 계정은
  남습니다. 비우려면 `apps/server`에서 `pnpm db:reset`(DB 전체를 비운다 — 개발 중 데이터도 사라진다).
- **로컬 GoTrue 리밋**(`apps/server/supabase/config.toml` `[auth.rate_limit]`): 이메일 로그인·가입은 IP 당 5분에 30회, 익명 가입은 시간당 30회입니다.
  그래서 방장은 워커당 한 번만 로그인해 세션을 이어 쓰고, 게스트 UI 는 시나리오 3 에서만 쓰며 나머지 참가자는 QA 계정(`member`)으로
  들입니다. 전체를 연달아 수십 번 돌리면 리밋에 걸릴 수 있습니다 — 잠시 뒤 다시 돌립니다.
- 워커는 하나입니다. 같은 머신의 다른 작업과 Docker 자원을 나눠 쓰므로 병렬로 돌리지 않습니다.
- 초대 링크는 클립보드에서 읽습니다. 시나리오가 방장 컨텍스트에 클립보드 권한을 줍니다.
- 실패했을 때: ① QA 로그인 404 면 서버가 `pnpm dev`가 띄운 것인지(§1 차단) ② trace 로 어느 단계에서 무엇을 기다리다 멈췄는지 본다
  ③ `data-testid`가 바뀌거나 사라졌으면 앱이나 시나리오를 맞추고, 동작이 기대와 다르면 앱 버그로 본다.

## 6. 커서 릴레이 e2e (`e2e/cursor-relay.e2e.ts`)

커서 통로(웹 `src/features/rooms/realtime/CURSOR_TRANSPORT.md`)가 실제 브라우저 · 실제 릴레이 서버(`apps/server`) · 로컬 Supabase 에서 도는지 본다.
단위 테스트(가짜 소켓)와 서버 테스트(Node ws 클라이언트)로는 볼 수 없는 것 — 브라우저가 `ws://localhost:<릴레이 포트>`로 붙는지, 두 통로가 실제로
갈리는지, 릴레이 장애에서 몇 초 만에 넘어가는지 — 를 판정한다.

**어느 소켓으로 나갔나**: 방장 페이지의 `page.on('websocket')` → `framesent`로 보낸 프레임을 모은다. 릴레이는 URL 이 `/cursor`로 끝나고 프레임이
`{"t":"msg","e":"cursor",...}`, Supabase 는 `/realtime/v1/websocket`이고 broadcast 가 바이너리 프레임(`@supabase/realtime-js`의 user broadcast push,
헤더 뒤에 이벤트 이름 `cursor`)이다. 이미 열린 소켓은 보이지 않으므로 감시를 붙인 뒤 방 화면을 다시 연다. 웹은 메시지마다 한 통로로만 보내므로
"그동안 보낸 커서가 모두 X 소켓 + 참가자 화면의 커서가 그 점에 그려짐"이면 X 를 거쳐 전달된 것이다.

**릴레이 제어**(`e2e/support/relay.ts`): `pnpm dev`가 띄운 릴레이(별도 프로세스 그룹 `pnpm dev:relay` → `relay-dev.mjs` → tsx watch → 서버)를
릴레이 포트의 LISTEN 프로세스에서 부모를 따라 올라가 찾는다.

| 동작        | 방법                                                                                                                                                 |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 죽이기      | 릴레이 프로세스 그룹에 SIGKILL — 서버가 갑자기 죽은 상황. 브라우저는 소켓이 바로 끊긴다                                                              |
| 멈추기      | 서버 프로세스에 SIGSTOP — 프로세스는 멈췄는데 TCP 는 살아 있는 상황. 브라우저는 응용 계층 ping(5초) · pong 대기(5초)로만 안다                        |
| 되살리기    | 멈춘 서버에 SIGCONT                                                                                                                                  |
| 다시 띄우기 | `pnpm dev`(dev.mjs)에 SIGUSR2 — dev.mjs 가 릴레이를 새로 띄우고 계속 관리한다(터미널의 `r` 키와 같다, [LOCAL_DEV.md](../../../docs/LOCAL_DEV.md) §1) |

- fixture `relay`가 테스트 뒤(실패해도) 멈춘 서버를 되살리고, 릴레이가 응답하지 않으면 다시 띄워 `/healthz` 200 까지 기다린다. 다시 띄운 릴레이도
  dev.mjs 가 관리하므로 `pnpm dev`를 끝내면 함께 내려가 고아로 남지 않는다. 다른 시나리오는 릴레이가 살아 있는 상태에서 시작한다.
- 릴레이가 `pnpm dev`가 띄운 것이 아니면(직접 띄운 `pnpm dev:relay`, 다른 프로세스가 포트를 잡음) 시나리오가 그 이유와 함께 바로 실패한다.
- 재연결 백오프(1초부터 두 배, 최대 30초) 때문에 다시 띄운 뒤 릴레이로 돌아오기까지 수 초~수십 초 걸린다. 시나리오 시간 제한은 150초다.
- 측정값은 `[cursor-relay] <구간>: <ms>` 줄로 출력되고 HTML 리포트의 annotation 에도 남는다.
