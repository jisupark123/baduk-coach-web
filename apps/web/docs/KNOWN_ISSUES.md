# Known Issues

반복해서 발생하는 플랫폼/렌더링 이슈와 그 해결책을 정리한다. 새 이슈의 근본 원인을 파악했다면
아래 템플릿에 맞춰 엔트리를 추가한다.

## 템플릿

```
### <제목>

- **증상**: ...
- **원인**: ...
- **해결**: ...
```

## 실시간 커서 튐 — 도착 간격 기반 속도 예측은 네트워크 지터에 폭주한다

- **증상**: 다른 참가자의 마우스 커서가 부드럽게 이어지지 않고 한 번씩 실제 경로 밖으로 튀었다가
  돌아온다.
- **원인**: **패킷 도착 간격**으로 속도를 계산해 다음 수신까지의 공백을 앞서 예측(외삽)해서
  그렸다. 네트워크 지터로 패킷 두 개가 몇 ms 간격으로 몰려 도착하면(발신 간격은 정상이어도) 그
  짧은 간격을 분모로 쓴 속도가 수십 배로 폭주해 예측점이 실제 경로 밖으로 크게 튀었다. 여기에
  더해 매 rAF 프레임마다 `setState` 로 리렌더를 일으켜(레이아웃 유발) 프레임 드랍이 겹치면 더
  거칠게 보였다.
- **해결**:
  - 외삽을 하지 않는다. 발신 측은 샘플(좌표 + 발신 측 `performance.now()`)을 묶어 보내고,
    수신 측은 버퍼에 쌓아 **"지금 − 시계 오프셋 − 재생 지연"** 시점을 받은 두 샘플 사이에서
    선형 보간한다. 화면 위치는 항상 실제로 받은 샘플을 잇는 선분 위에 있으므로 경로 밖으로 튀지
    않고, 패킷이 조금 늦게 와도 재생 지연(버퍼)이 흡수해 멈칫거리지 않는다
    (`src/features/rooms/realtime/cursor.ts`).
  - 시계 오프셋(수신 시각 − 발신 시각)은 **관측 최솟값**으로 추정한다. 기기 간 시계를 직접
    비교하지 않고, 늦게 도착한 패킷에 재생 시각이 끌려가지 않는다.
  - 좌표를 React state 가 아니라 ref 에 두고, rAF 루프에서 DOM 엘리먼트의 `transform` 을
    직접 갱신해 매 프레임 리렌더를 없앴다 (`src/features/rooms/realtime/useRoomCursors.ts`,
    `src/app/rooms/[id]/_components/CursorOverlay.tsx`).

## 실시간 커서가 실제 멈춘 자리와 다른 곳에 멈춘다 — throttle 트레일링이 오래된 인자를 보낸다

- **증상**: 상대가 마우스를 멈추면 내 화면의 커서가 실제 위치보다 조금 뒤(이동 경로 중간)에
  멈춘다. 움직이는 동안에도 커서가 한 박자 늦게 따라온다.
- **원인**: 흔한 leading + trailing `throttle` 구현은 쿨다운 중 **처음 호출된 인자**로
  트레일링 실행을 예약하고 이후 호출은 버린다. 커서 송신에 쓰면 트레일링
  패킷은 항상 최대 한 간격만큼 묵은 좌표이고, 그 뒤에 멈춘 최종 좌표는 영영 전송되지 않는다.
- **해결**: 커서 송신은 이런 throttle 을 쓰지 않고, 샘플 버퍼에 최신 좌표를 쌓아 두었다가 예약
  시점이 아니라 **전송 시점의 버퍼**를 보낸다. 버퍼 끝은 항상 최신 좌표로 덮어쓴다
  (`appendSample`, `useCursorBroadcast`). 마지막 값이 중요한 연속 입력(커서·드래그 등)에는
  이런 throttle 을 쓰지 않는다.

## 오프라인에서 router.refresh() — 방 화면이 브라우저 오프라인 페이지로 바뀐다

- **증상**: 네트워크가 끊긴 상태에서(또는 복구 직후) 방 화면이 통째로 사라지고 브라우저의
  "인터넷에 연결되어 있지 않습니다" 페이지가 뜬다.
- **원인**: `router.refresh()` 는 RSC 를 fetch 하는데, 이 요청이 실패하면 Next 가
  (`router-reducer/fetch-server-response.js` 의 catch) 브라우저 하드 내비게이션으로 폴백한다.
  실시간 핸들러 · 재동기화 · 방장 변경 effect 가 오프라인에서 refresh 를 부르면 그대로 폴백이 일어난다.
  `online` 이벤트 직후에도 아직 네트워크가 불안정해 같은 일이 생길 수 있다.
- **해결**: refresh 를 `useSafeRefresh`(`navigator.onLine` 일 때만 호출) 한 곳으로 모았다.
  `online` 이벤트에서는 refresh 하지 않고 채널을 재생성하며, 구독이 성립(SUBSCRIBED)한 시점에
  refresh 를 포함한 전체 재동기화를 한다 (`src/features/rooms/realtime/useSafeRefresh.ts`,
  `RoomChannelProvider.tsx`).

## realtime-js 에서 같은 topic 채널을 다시 만들면 낡은 채널이 돌아온다

- **증상**: 재연결 · StrictMode 이중 마운트 직후 새 채널이 구독되지 않거나, 이미 닫힌 채널에
  핸들러만 붙어 실시간 이벤트가 오지 않는다.
- **원인**: `supabase.channel(topic)` 은 같은 topic 의 채널이 목록에 남아 있으면 새로 만들지 않고 그
  채널을 돌려준다. 목록에서는 `removeChannel` 의 `unsubscribe()` 가 끝난 뒤에야 빠지므로, 정리와
  재생성이 겹치면 낡은 채널을 받는다. `unsubscribe()` 가 실패(timeout)하면 `teardown()` 도 호출되지
  않아 목록에 계속 남는다.
- **해결**: 정리할 때의 `removeChannel` Promise 를 모듈 레벨(`pendingRemoval`)에 보관해 다음 join 이
  기다리게 했다. 죽은 소켓에서 오래 막히지 않도록 대기에 상한을 두고, 그 뒤에도 같은 topic 채널이
  남아 있으면 `removeChannel` 로 마저 정리한다 (`RoomChannelProvider.tsx`).

## loading.tsx 아래에서 router.refresh() 로는 notFound() 가 화면에 반영되지 않는다

- **증상**: 방에서 추방되거나 방이 삭제된 뒤 `router.refresh()` 를 했는데 not-found 화면으로 바뀌지 않고
  낡은 방 화면이 그대로 남는다. RSC 응답에는 not-found 마커가 들어 있다. 첫 진입(문서 요청)에서는
  같은 `notFound()` 가 정상적으로 그려진다.
- **원인**: `loading.tsx` 가 있으면 페이지가 Suspense 안에서 스트리밍된다. 그 안에서 던져진 `notFound()` 가
  refresh(전환) 응답으로 도착하면 클라이언트가 not-found 경계로 넘기지 못한다. `loading.tsx` 를 빼면 재현되지 않는다.
- **해결**: 방이 사라진 것을 감지하면(`syncRoom` 이 에러 없이 null) `router.refresh()` 대신
  `window.location.reload()` 로 새 문서를 받는다. 오프라인에서는 호출하지 않는다 (위 오프라인 항목).
  `members` broadcast 에서도 `syncRoom` 으로 감지한다 (`RoomStateProvider.tsx`).

## 연달아 착수하면 중간 위치 착수로 오판된다 — 앞선 쓰기의 room broadcast 가 낙관적 값을 되돌린다

- **증상**: 빠르게 연달아 두면 마지막 수인데도 "N수 이후의 수순을 지울까요?" 확인창이 뜬다(확인하면
  "다른 참가자가 먼저 두었습니다"). 수순 넘기기를 연타하면 클릭 일부가 씹히거나 위치가 잠깐 되돌아간다.
- **원인**: 착수 · 재생 위치 이동은 `room.viewIndex` 를 낙관적으로 먼저 올리고 서버에 쓴다. 그런데 1수
  쓰기의 `room` broadcast(`view_index=1`)가 2수를 낙관적으로 반영한 뒤에 도착하면, 수신 핸들러가 방 상태를
  통째로 덮어써 재생 위치가 1로 돌아간다. 수순(ops)은 2수 그대로라 그 순간의 클릭이 "중간 착수"로 판정된다.
  OCC(`p_expected_index`)가 서버 데이터는 지키지만 화면 판정은 어긋난다.
- **해결**: 연달아 쓰는 필드는 `patchRoom` 대신 `writeRoom(patch, write)` 로 쓴다. 쓰기가 진행 중인 필드는
  broadcast · 재조회가 덮어쓰지 않고(`mergeServerState`), 그동안 막아 둔 서버 값이 로컬과 달랐다면 쓰기가
  모두 끝난 뒤 `syncRoom` 으로 한 번 맞춘다 (`src/features/rooms/realtime/optimistic.ts`,
  `RoomStateProvider.tsx`). 절단 확인창은 클릭 시점의 위치(`fromIndex`)를 들고 있다가, 확인하는 동안 수순이
  바뀌었으면 착수하지 않는다 (`BoardProvider.tsx`).

## supabase start 가 PostgREST 이미지를 받지 못해 실패한다 — supabase link 가 남긴 운영 버전 파일

- **증상**: `supabase start` 가 `failed to pull docker image from all registries: public.ecr.aws/supabase/postgrest:v17.1 ... not found`
  (LegacyImagePrepullError)로 실패한다 (Supabase CLI 2.115.0).
- **원인**: `supabase link` 는 운영 프로젝트의 서비스 버전을 `supabase/.temp/*-version` 파일에 적어 두고, CLI 는 로컬 스택도
  그 버전의 이미지로 띄운다. `supabase/.temp/rest-version` 에 적힌 운영 PostgREST 버전(v17.1)은 공개 레지스트리
  (public.ecr.aws, ghcr.io, docker.io)에 태그가 없다.
- **해결**: `pnpm db:start` 때 `dropUnavailableRestVersion()` 이 그 버전의 이미지가 로컬에 없고 레지스트리에도 태그가 없다고
  확인되면(네트워크 오류 등은 건드리지 않는다) 파일을 `rest-version.unavailable` 로 치워 CLI 기본 버전으로 띄운다
  (`apps/server/scripts/stack.mjs`). `supabase link` 를 다시 하면 파일이 돌아오지만 다음 `db:start` 가 다시 처리한다. `supabase start` 를
  직접 부르다 만나면 그 파일을 치운다.

## 첫 supabase start 에서 Studio 컨테이너가 mount 오류로 실패한다 — supabase/snippets 폴더가 없다

- **증상**: `failed to start docker container "supabase_studio_...": error while creating mount source path '.../supabase/snippets':
chown .../supabase/snippets: permission denied` 로 스택 전체가 내려간다. 다시 실행하면 성공한다.
- **원인**: Studio 가 `supabase/snippets` 를 마운트하는데, 폴더가 없으면 Docker 가 만들면서 chown 을 시도하다 실패한다
  (macOS Docker Desktop). 폴더 자체는 만들어지므로 두 번째 실행은 통과한다.
- **해결**: `start()` 가 `supabase start` 전에 폴더를 미리 만든다 (`apps/server/scripts/stack.mjs`).

## 로컬에서 메인·worktree 를 동시에 띄우면 서로 로그인이 풀린다 — 세션 쿠키는 포트로 격리되지 않는다

- **증상**: 메인·worktree(또는 다른 로컬 Supabase 앱)를 동시에 띄워 한 쪽에서 로그인하면, 다른 포트의 앱 세션이 사라지거나
  인증 오류가 난다.
- **원인**: `@supabase/ssr` 의 기본 세션 쿠키 이름은 Supabase URL 호스트의 첫 조각으로 정해져, 로컬 스택
  (`http://127.0.0.1:<포트>`)은 전부 `sb-127-auth-token` 이 된다. 쿠키는 포트로 격리되지 않아 localhost 의 모든 포트가 같은
  쿠키를 공유한다.
- **해결**: `pnpm dev` 가 체크아웃별 `NEXT_PUBLIC_SUPABASE_COOKIE_NAME` 을 넘기고(`appEnv`, `scripts/dev/local-env.mjs`),
  `src/shared/lib/supabase/cookie-options.ts` 의 `cookieOptions` 를 브라우저·서버·proxy 클라이언트가 `cookieOptions.name` 으로
  쓴다 (`client.ts`, `server.ts`, `src/proxy.ts`). 값이 없으면(운영·`pnpm dev:remote`) 기본 이름을 그대로 쓴다. 새 Supabase
  클라이언트를 만들 때 이 `cookieOptions` 를 빠뜨리면 그 클라이언트만 다른 쿠키를 본다.

## worktree 스택이 메인과 다른 이미지를 새로 받아 Docker 디스크가 가득 찬다 — 버전 고정 파일은 메인에만 있다

- **증상**: worktree 에서 처음 스택을 띄우면 postgres·gotrue·storage 이미지를 다시 내려받고, 받는 도중
  `failed to extract layer ...: no space left on device` 로 실패한다.
- **원인**: CLI 는 `supabase link` 가 적어 둔 `supabase/.temp/*-version`(운영 프로젝트 버전)의 이미지로 로컬 스택을 띄운다.
  `.temp` 는 gitignored 라 worktree 에는 없고, 없으면 CLI 기본 버전(다른 태그)을 쓴다. 메인과 worktree 가 서로 다른 이미지
  세트(수 GB)를 받게 되어 Docker VM 디스크가 찬다.
- **해결**: worktree 의 `db:start` 가 메인의 `*-version` 파일을 자기 `supabase/.temp` 로 맞춘다(`syncPinnedVersions()`,
  `apps/server/scripts/stack.mjs`). 버전 파일만 옮기므로 worktree 가 운영 프로젝트에 link 되지는 않는다. 이미 받은 다른 버전 이미지는
  `docker image prune -a` 로 정리한다(쓰는 중인 이미지는 지워지지 않는다).

## 브랜치 이름이 긴 worktree 에서 스택을 찾지 못한다 — Supabase CLI 가 프로젝트 ID 를 40자에서 자른다

- **증상**: 브랜치 이름이 긴 worktree(에이전트 worktree 등)에서 e2e 의 DB 조작이 `No such container: supabase_db_...`로 실패하고,
  `pnpm wt rm`이 그 스택의 볼륨을 남기며, `pnpm wt gc`가 살아 있는 worktree 의 스택을 고아로 보고 지운다.
  동시 스택 상한(`WT_MAX_RUNNING`)도 자기 스택을 다른 스택으로 센다.
- **원인**: CLI 는 컨테이너·볼륨 이름과 `com.supabase.cli.project` 라벨에 프로젝트 ID 의 앞 40자만 쓴다. `.worktree.json`에는
  잘리지 않은 ID(접두사 19자 + slug 최대 30자)가 적혀 있어, 그 값으로 컨테이너 이름을 만들거나 라벨과 비교하는 곳이 모두 어긋난다.
- **해결**: slug 를 줄여 프로젝트 ID 가 처음부터 40자를 넘지 않게 한다(`MAX_PROJECT_ID_LENGTH`·`slugify`,
  `scripts/dev/worktree-info.mjs`). 그 전에 만든 worktree 는 `.worktree.json`에 긴 ID 가 남아 있으므로 `pnpm db:destroy` 후
  `.worktree.json`을 지우고 `pnpm wt enable`로 다시 붙인다.

## Playwright 가 `pnpm dev`를 직접 띄우면 테스트가 끝나도 종료되지 않는다 — 기본 종료 신호가 SIGKILL 이다

- **증상**: 서버가 떠 있지 않은 상태에서 `pnpm test:e2e`를 돌리면 테스트는 모두 통과하는데 명령이 끝나지 않는다. next 프로세스가
  부모 없이(ppid 1) 남아 웹 포트를 계속 잡고 있다.
- **원인**: Playwright `webServer`는 끝낼 때 기본으로 SIGKILL 을 보낸다. `scripts/dev/dev.mjs`는 next 를 별도 프로세스 그룹으로
  띄우고 자기가 받은 신호를 그룹에 전달해 정리하는데, SIGKILL 은 받을 수 없어 next 가 고아로 남는다. 그 next 가 webServer 의 출력
  파이프를 잡고 있어 Playwright 도 끝나지 않는다.
- **해결**: `playwright.config.ts`의 `webServer.gracefulShutdown`을 SIGTERM 으로 둔다 — dev.mjs 가 신호를 받아 next 그룹을 정리한다.
  남은 고아 프로세스는 다음 `pnpm dev`가 정리한다.

## 실시간 커서가 상대 화면에서 살짝 오른쪽 · 아래로 보인다 — 좌표 기준 상자와 화살표 끝 보정이 어긋났다

- **증상**: 내 마우스 위치가 상대 화면에서 아주 살짝 오른쪽 · 아래에 보인다. 판 크기에 따라 어긋나는 정도가
  달라 보인다.
- **원인**: 두 가지가 겹쳤다.
  - 커서 아이콘(20px)의 화살표 끝은 아이콘 왼쪽 위에서 약 3.45px 지점인데, 원격 커서는 2px 만 당겨 그렸다.
    약 1.5px 의 고정 오차라 칸이 좁은(작은) 판일수록 크게 느껴진다.
  - 판을 상태 테두리 두께(2px)만큼 안쪽에 두면서도 커서 좌표는 테두리를 포함한 바깥 상자 기준으로 정규화했다.
    판 크기가 다른 두 화면에서 테두리 비율이 달라 위치에 따라 최대 2px 가량 어긋난다.
- **해결**: 커서 좌표의 기준을 테두리 안쪽 판 영역으로 바꿨다 — 보내는 쪽(`useCursorBroadcast`)과 그리는 쪽
  (`CursorOverlay`)이 같은 영역을 쓴다 (`src/app/rooms/[id]/_components/BoardStage.tsx`). 화살표 끝 보정은
  `POINTER_TIP` 하나로 모아 원격 커서의 당김 값과 내 커서의 CSS hotspot 이 같은 값을 쓴다
  (`src/features/rooms/realtime/cursor-icon.ts`). 커서 좌표계에 쓰는 상자를 바꿀 때는 양쪽을 함께 바꾼다.

## 커서 릴레이 서버가 조용히 죽으면 브라우저가 한참 모른다 — WebSocket close 이벤트는 TCP 단절을 기다린다

- **증상**: 릴레이 서버 VM 이 꺼지거나 네트워크에서 떨어져도 브라우저의 WebSocket 은 열린 상태(`OPEN`)로 남고,
  그동안 릴레이로 보낸 커서가 전부 사라진다. Supabase 로의 자동 전환도 일어나지 않는다.
- **원인**: 상대가 FIN/RST 없이 사라지면 브라우저는 TCP 재전송 시간 초과(수 분)까지 단절을 모른다.
  `send()` 는 버퍼에 쌓기만 해서 실패하지 않고, 이때 `close()` 를 불러도 닫는 핸드셰이크가 끝나지 않아
  `close` 이벤트가 한참 뒤에야 온다.
- **해결**: ready 상태에서 응용 계층 `ping` 을 5초마다 보내고 5초 안에 `pong` 이 없으면 죽은 연결로 본다(감지까지
  최대 약 10초). 그 소켓은 `close` 이벤트를 기다리지 않고 핸들러를 떼어 버린 뒤 곧바로 재연결 절차로 넘어간다 —
  늦게 오는 이벤트가 새 소켓의 상태를 건드리지 않는다 (`src/features/rooms/realtime/cursor-relay.ts`,
  `src/features/rooms/realtime/CURSOR_TRANSPORT.md`).

## Google 로그인 사용자가 커서 릴레이에 영영 붙지 못한다 — join 의 access token 이 프레임 크기 제한에 걸린다

- **증상**: 게스트 · QA 계정은 릴레이로 커서가 오가는데, Google 로그인 사용자는 늘 Supabase 로만 보낸다. 오류 화면도 로그도 없이
  릴레이 연결이 ready 없이 핸드셰이크 시간 초과(10초)와 재연결을 반복한다.
- **원인**: 릴레이 프레임 상한(2048바이트)이 join 에도 걸려 있었다. join 에 싣는 Supabase access token 은 user_metadata(이름 · 아바타 URL 등)를
  담아 Google 로그인 사용자면 1.5KB 를 넘기 쉽다. 웹은 넘치는 프레임을 보내지 않고 버리고(서버는 받으면 `1009`로 닫는다), ready 가 오지 않아
  핸드셰이크 시간 초과 → 재연결만 반복했다. 짧은 토큰을 쓰는 단위 테스트 · 로컬 QA 계정으로는 드러나지 않는다.
- **해결**: 계약을 나눴다 — msg 는 2048바이트, join 등 그 밖의 프레임은 8192바이트(`@baduk-coach/contracts`의 `RELAY_MAX_MSG_FRAME_BYTES` ·
  `RELAY_MAX_FRAME_BYTES`). 서버는 ws `maxPayload`를 8192 로 두고 msg 만 따로 2048 로 거른다. 양쪽 테스트가 약 3KB 토큰의 join 을 확인한다.

## e2e 를 돌린 뒤 `pnpm lint`가 한참 멈춘다 — Playwright 리포트의 trace 뷰어 번들을 검사한다

- **증상**: e2e 가 한 번 실패한 뒤로 `pnpm lint`(· `pnpm check`)가 몇 분씩 끝나지 않는다.
- **원인**: 실패한 시나리오가 있으면 HTML 리포트(`e2e/.results/report/`)에 trace 뷰어(압축된 JS 번들 수 MB)가 함께 담긴다. `e2e/.results`는
  gitignore 되어 있지만 ESLint 는 `.gitignore`를 읽지 않아 그 번들까지 검사했다.
- **해결**: `eslint.config.mjs`의 무시 목록에 `e2e/.results/**`를 넣었다. 생성물 폴더를 새로 만들면 무시 목록에도 더한다.
