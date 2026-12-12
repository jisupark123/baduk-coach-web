# 커서 통로

방 참가자의 커서 위치를 실어 나르는 경로. 커서만 다룬다 — 접속자(Presence) · 수순 · 방 상태는 계속 Supabase 방 채널(`RoomChannelProvider`)이다.

## 1. 구성

| 파일                          | 역할                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| `cursor-transport.ts`         | 통로 약속(`CursorTransport`: `isReady` · `send` · `subscribe`)과 Supabase broadcast 구현 |
| `cursor-relay-protocol.ts`    | 릴레이 서버가 보낸 프레임의 해석 · 검증(받는 방향)                                    |
| `cursor-relay.ts`             | 릴레이 WebSocket 통로. 연결 · join · ready · 생존 확인 · 재연결                        |
| `cursor-failover.ts`          | 릴레이 + Supabase 를 묶은 자동 전환 통로와 경로 선택 규칙(`chooseCursorRoute`)         |
| `CursorTransportProvider.tsx` | 방 화면에 통로를 하나만 만든다. 커서 훅은 `useCursorTransport()` 로 이것을 읽는다       |

커서 훅(`useRoomCursors.ts`)은 통로 약속만 본다. 어떤 통로를 쓰는지 모른다.

릴레이 서버(`apps/server`)와 공유하는 와이어 프로토콜(프레임 타입 · 종료 코드 · 크기 제한 · 이벤트 이름 형식)은 계약 패키지
`@baduk-coach/contracts`(레포 루트의 `packages/contracts`)에 있다. 바꾸면 서버도 함께 바뀐다.

## 2. 환경변수

- `NEXT_PUBLIC_CURSOR_RELAY_URL`: 릴레이 주소, 경로까지 포함한 전체 URL(예: `wss://relay.example.com/cursor`). 빌드 때 박힌다.
- 없거나 비었거나 `ws:`/`wss:` 주소가 아니면 릴레이 연결을 아예 만들지 않고 Supabase 통로만 쓴다(릴레이를 들이기 전과 같다).

## 3. 자동 전환 규칙

- **수신**은 항상 두 통로를 모두 듣는다.
- **송신**은 메시지마다 한 통로만 고른다. 양쪽에 겹쳐 보내지 않는다.
  - 릴레이가 ready 이고, Presence 로 보이는 다른 접속자(나 제외) **전원**이 릴레이 `peers` 에 있으면 릴레이.
  - 아니면 Supabase. Supabase 도 준비되지 않았으면 버린다.
- 받는 쪽이 둘 다 들으므로 보내는 쪽은 "모두가 받을 수 있는 경로"만 고르면 된다. 서버가 죽었을 때뿐 아니라 상대 한 명만
  릴레이에 못 붙었을 때도 그 사람에게 커서가 보인다.

## 4. 릴레이 연결 수명

- 연결할 때마다 Supabase 세션의 access token 을 읽어 `join` 을 보낸다. 세션이 없거나 세션 사용자가 화면의 나와 다르면 연결하지 않는다.
- ready 상태에서 5초마다 `ping`, 5초 안에 `pong` 이 없으면 죽은 연결로 보고 버린다. 서버가 조용히 죽으면 이것으로만 알 수 있다.
  **감지까지 최대 약 10초**이고 그동안 릴레이로 보낸 커서는 사라진다. 감지 뒤에는 `isReady()` 가 false 라 Supabase 로 보낸다.
- 소켓을 만든 뒤 10초 안에 ready 가 오지 않아도 버린다.
- 프레임 크기: msg 는 2048바이트, join 은 8192바이트까지 보낸다(join 의 access token 은 Google 로그인 사용자면 1.5KB 를 넘기 쉽다).
  넘는 프레임은 서버가 연결째 닫으므로(`1009`) 보내지 않고 버린다. join 을 버리면 ready 가 오지 않아 위 10초 뒤 다시 시도한다.
- 재연결: 1초부터 두 배씩, 최대 30초(절반 범위 지터). ready 가 되면 처음으로 돌아간다.
  - `4401`: 바로 세션을 다시 읽어 붙는다. 연달아 `4401` 이면 백오프.
  - `4403`: 60초 이상 기다린다.
  - 브라우저 `online` 이벤트: 대기를 건너뛰고 바로 붙는다(`4403` 대기 중은 제외).
- 클라이언트가 닫을 때는 `1000` 을 쓴다.

## 5. 한계

- Presence 와 릴레이 `peers` 는 따로 갱신된다. 새 참가자가 Presence 에만 먼저 보이면 그 사이엔 Supabase 로 보낸다(손해 없음).
  반대로 상대의 릴레이 연결이 죽었는데 서버가 아직 `peers` 에서 빼지 않았으면, 그동안 그 상대에게는 커서가 가지 않는다.
- `peers` · Presence 는 사용자 단위다. 같은 사용자가 탭 여러 개로 들어와 일부 탭만 릴레이에 붙어 있으면 나머지 탭은 커서를 못 받는다.
- 경로가 바뀌는 순간에는 통로마다 지연이 달라 패킷 순서가 뒤집힐 수 있다. 발신 시각으로 1초 이내만큼 늦게 온 옛 `cursor`
  패킷은 받는 쪽이 버린다(`applyCursorSamples`, `CURSOR_REORDER_TOLERANCE_MS`). 다만 `cursor_leave` 보다 늦게 온 `cursor` 는
  커서를 stale 정리(10초)까지 다시 보이게 한다. 경로는 접속 구성이 바뀔 때만 바뀌므로 드물다.
