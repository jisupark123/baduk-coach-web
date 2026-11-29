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
- **원인**: `applyCursorMove` 가 **패킷 도착 간격**으로 속도를 계산해 다음 수신까지의 공백을
  앞서 예측해서 그렸다. 네트워크 지터로 패킷 두 개가 몇 ms 간격으로 몰려 도착하면(발신 간격은
  정상이어도) 그 짧은 간격을 분모로 쓴 속도가 수십 배로 폭주해 예측점이 실제 경로 밖으로 크게
  튀었다. 여기에 더해 매 rAF 프레임마다 `setState` 로 리렌더를 일으켜(레이아웃 유발) 프레임
  드랍이 겹치면 더 거칠게 보였다.
- **해결**:
  - 속도 예측을 걷어내고, **발신 측 타임스탬프 간격**(같은 발신자의 연속 패킷 간 상대 간격만
    사용 — 기기 간 시계는 비교하지 않는다)으로 세그먼트 재생 시간을 정해 마지막 두 좌표를 잇는
    선분을 선형으로 따라가도록 바꿨다. 화면 위치는 항상 `from`→`to` 선분 위에 있으므로 실제
    경로 밖으로는 절대 튀지 않는다 (`src/features/rooms/realtime/cursor.ts`).
  - 좌표를 React state 가 아니라 ref 에 두고, rAF 루프에서 DOM 엘리먼트의 `transform` 을
    직접 갱신해 매 프레임 리렌더를 없앴다 (`src/features/rooms/realtime/useRoomCursors.ts`,
    `src/app/rooms/[id]/_components/CursorOverlay.tsx`).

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
