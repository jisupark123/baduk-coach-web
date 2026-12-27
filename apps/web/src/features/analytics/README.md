# 방문 기록 (analytics)

방문자가 어디서 들어와 무엇을 보고 어디까지 갔는지 익명으로 남긴다. 외부 분석 도구는 쓰지 않고 우리 Supabase 에 저장한다.

어떤 기록이 있고 각각 무엇을 뜻하는지는 [analytics.type.ts](./analytics.type.ts)와 [events/](./events)의 타입이 정한다. 여기에는 목록을 옮겨 적지 않는다.

## 원칙

- **누구인지 알 수 있는 값은 남기지 않는다.** 이름, 연락처, 계정, 방 ID, 초대 토큰, 기보, 방문자가 적은 글이 그렇다. 주소의 쿼리(방 ID, 초대 토큰)는 버리고, [route-path.ts](./route-path.ts)가 화면의 이름(`/rooms`는 `/rooms/[id]`)으로 바꾼다. 로그인 도중 거치는 `/auth/*`는 화면으로 세지 않는다.
- **탭 하나가 방문 하나다.** `visit_id`는 탭을 닫으면 사라진다. 그래서 재방문율과 순 방문자 수는 알 수 없다. 새 탭으로 연 페이지는 새 방문이고, 이때 `referrer_host`가 우리 도메인이다.
- **화면을 막지 않는다.** `track()`은 기다리지 않고 실패해도 던지지 않는다.
- **떠난 것은 부재로 본다.** "시작했는데 결과가 없다"가 이탈이다. 그래서 결과를 남기는 행동에는 시작 기록도 둔다.
- **DB 에서 이미 셀 수 있는 것은 남기지 않는다.** 상담 신청처럼 유입 경로와 이어 봐야 하는 것만 예외다.

## 흐름

```
track() → 탭 저장소의 큐 → 5초마다 묶어서 전송 → record_analytics_events() → private.analytics_events
```

- 탭이 가려지거나 화면을 떠나면 바로 보낸다(`keepalive`).
- 도착을 확인한 뒤에만 큐에서 뺀다. 두 번 보내도 DB 가 `id`로 걸러 한 번만 남는다.
- 서버 오류나 오프라인이면 남겨 두고 다시 보낸다. 거절(4xx)되면 버리고 콘솔에 남긴다.
- 로그인한 사람의 토큰을 붙이지 않는다.
- 검색 로봇은 기록하지 않는다([env.ts](./env.ts)).

| 파일                           | 하는 일                                                                |
| ------------------------------ | ---------------------------------------------------------------------- |
| `track.ts`                     | 화면에서 부르는 함수. 공통 값을 붙여 큐에 넣는다                       |
| `queue.ts` · `sync.ts`         | 아직 보내지 못한 기록과, 보내는 때                                     |
| `analytics.api.ts`             | 묶음 하나를 보내고 다시 보낼지 버릴지 정한다                           |
| `visit.ts` · `env.ts`          | 방문 번호, 유입 경로, 관리자 표시, 배포 환경                           |
| `admin-visit.ts`               | 관리자로 로그인한 브라우저를 표시한다                                  |
| `page-view.ts` · `login.ts`    | 화면에 머문 시간, 구글에 다녀온 로그인 결과                            |
| `components/AnalyticsHost.tsx` | `providers.tsx`에 하나만 둔다. 방문·화면 이동을 기록하고 전송을 돌린다 |
| `components/TrackOnMount.tsx`  | "화면이 열렸다"를 한 번 기록할 때 쓴다                                 |
| `components/SectionViews.tsx`  | 홈의 어느 구역까지 읽었는지 기록한다                                   |

## 기록을 더할 때

1. `events/`의 타입에 kind 와 props 를 더하고, 무엇을 뜻하는지 그 자리에 적는다. 이름은 소문자와 `_`로 40자까지다.
2. 화면에서 `track()`을 부른다. 새 화면이면 `route-path.ts`에도 더한다.
3. 새로운 종류의 정보라면 개인정보 처리방침(`/privacy`)을 함께 고친다.

DB 는 모양과 크기만 확인하므로 마이그레이션은 필요 없다. 하루 요약에 넣을 때만 필요하다.

## 보는 법

SQL 로만 읽는다. **`private.analytics_events`가 아니라 `private.visitor_analytics_events`를 읽는다.** 운영 도메인에서 온 손님의 기록만 담은 뷰라 개발·Preview 의 기록과 관리자의 방문이 빠져 있다.

- 관리자로 로그인한 브라우저는 그때부터 계속 관리자로 표시된다. 로그아웃해도 남는다.
- 한 번이라도 표시된 방문은 표시되기 전의 기록까지 통째로 뺀다.
- 관리자가 한 번도 로그인하지 않은 브라우저나 시크릿 창은 알아보지 못해 손님으로 센다.

유입 경로별로 상담 신청까지 간 방문:

```sql
with visits as (
  select visit_id,
         max(props->>'referrer_host') filter (where kind = 'visit_started') as referrer_host,
         max(props->>'utm_source') filter (where kind = 'visit_started') as utm_source,
         bool_or(kind = 'home_section_viewed' and props->>'section' = 'apply') as saw_form,
         bool_or(kind = 'consult_form_started') as started,
         bool_or(kind = 'consult_submit_result' and props->>'result' = 'submitted') as submitted
  from private.visitor_analytics_events
  where received_at > now() - interval '28 days'
  group by visit_id
)
select referrer_host, utm_source, count(*) as visits,
       count(*) filter (where saw_form) as saw_form,
       count(*) filter (where started) as started,
       count(*) filter (where submitted) as submitted
from visits
group by 1, 2
order by visits desc;
```

- 누구나 남길 수 있는 함수라 장난 기록이 섞일 수 있다.
- 네이버·구글의 검색어는 오지 않는다. 검색어는 서치 콘솔과 서치어드바이저에서 본다. 홍보 링크에는 `utm_source`를 붙여야 가를 수 있다.
- `page_left`는 휴대폰에서 브라우저를 닫으면 빠질 수 있다. 머문 시간은 평균보다 중앙값으로 본다.

## 하루 요약

매일 아침 9시(한국 시간)에 전날의 방문 수, 들어온 곳, 신청 단계를 event-logs 채널로 보낸다. DB 의 cron 이 `private.send_analytics_daily_summary()`를 부르고, 손님의 기록만 센다(위의 뷰를 읽는다). 웹훅 주소는 Vault 에 넣는다([Slack 알림](../../shared/lib/slack/README.md)). 이벤트의 이름이나 값을 바꾸면 요약 함수도 새 마이그레이션으로 고친다.

들어온 곳은 방문이 많은 5곳을 `naver/cpc 12 (신청 2)`처럼 적는다. 괄호는 그날 상담 신청까지 간 방문의 수이고 없으면 적지 않는다.

- 홍보 링크는 `utm_source/utm_medium`으로, 표시가 없으면 이전 사이트의 도메인으로 적는다.
- "사이트 내 이동"은 우리 사이트의 링크를 새 탭으로 연 방문이다. 처음 어디서 왔는지는 이어지지 않는다.
- "직접 방문"은 이전 사이트를 모르는 방문이다. 카카오톡이나 문자에서 누른 링크도 여기에 섞이므로 `utm_source`를 붙여 보낸다.

보내지 않고 본문만 볼 때:

```sql
select private.analytics_daily_summary('2026-12-27');
```

## 보관

1년이 되면 매일 도는 cron 이 지운다. 기간을 바꾸면 개인정보 처리방침의 문구도 함께 바꾼다.

## 운영에 처음 올릴 때

마이그레이션(`20261227180000_analytics_events.sql`, `20261228110000_analytics_daily_summary.sql`, `20261228120000_exclude_internal_activity.sql`, `20261228130000_slack_notices.sql`, `20261228140000_analytics_summary_sources.sql`)을 운영에 적용한 뒤(레포 루트의 `docs/LOCAL_DEV.md` §8) 웹을 배포한다. 순서가 바뀌면 그동안의 기록은 버려진다. 화면은 그대로 동작한다.
