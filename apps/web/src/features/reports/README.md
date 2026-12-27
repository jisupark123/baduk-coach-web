# 기보 리포트

사범님이 쓴 기보 리포트를 만들고 보여 준다. 지금은 홈에 거는 **견본**과 **수요 확인용 신청 창**만 다룬다. 받는 학생, 기보 접수, 발송은 없다.

리포트에 무엇을 담고 어떻게 소개할지는 레포 루트의 `docs/marketing/POSITIONING.md`가 정한다.

## 화면

| 주소                  | 누가 보나                        | 하는 일                                                                           |
| --------------------- | -------------------------------- | --------------------------------------------------------------------------------- |
| `/admin/reports`      | 관리자 (그 외 없는 페이지 안내) | 목록, 기보(SGF)로 새 리포트 만들기, 공개 전환, 삭제                               |
| `/admin/reports/edit?id=<id>` | 관리자 (그 외 없는 페이지 안내) | 장면과 참고도 놓기, 설명·총평·공부 방향 쓰기, 저장                                |
| `/reports?id=<id>`    | 공개하면 누구나, 초안은 관리자만 | 완성된 리포트. 검색에는 내보내지 않는다                                           |
| `/`                   | 누구나                           | 공개한 견본이 기보 리포트 소개에 만든 순서로 나온다. 고르면 장면 하나를 미리 본다 |

공개하려면 장면이 하나 이상 있고, 장면 설명·참고도 수순·총평·공부 방향이 모두 채워져 있어야 한다. 공개 중인 리포트를 고쳐 저장하면 바로 반영된다.

## 편집 화면

판 왼쪽의 책갈피로 고칠 곳을 고르고, 오른쪽에서 쓴다([ReportEditor.tsx](../../app/admin/reports/edit/_components/ReportEditor.tsx)). 책갈피는 기본 정보, 장면들(수 번호 순서), 총평의 순서다.

- 수를 넘기면 오른쪽에 그 수의 해설과 참고도가 열린다. 해설이 없는 수에서는 "해설 추가"로 장면을 만든다. 첫 수를 두기 전의 판(0수)에도 쓸 수 있다.
- 장면에는 제목이 없다. 편집 화면과 리포트 모두 "37수"처럼 수 번호로만 부른다.
- 설명이나 참고도의 수순이 빈 장면, 총평이나 공부 방향이 빈 총평 책갈피에는 점을 찍는다. 모두 공개하려면 채워야 하는 것들이다.
- 수순 막대 아래의 눈금은 해설이 있는 수의 자리다.
- "미리보기"는 저장하지 않은 내용까지 지금 편집 중인 그대로 책으로 보여 준다. 저장하지는 않는다.
- 공개는 여기서 할 수 있지만, 초안으로 돌리는 것은 목록에서만 한다.

## 리포트 상세의 책

`/reports?id=<id>`는 펼친 책 모양이다([ReportBook.tsx](../../app/reports/_components/ReportBook.tsx)). 첫 장은 하이라이트, 그다음은 장면들, 마지막은 총평과 공부 방향이다.

- 장은 책 양옆의 버튼, ←/→ 키, 책갈피로 옮긴다. 버튼은 늘 화면 안에 있고, 좁은 화면에서는 화면 아래에 붙는다.
- 넓은 화면(1280px 이상)에서는 책의 크기가 고정이고, 창에 맞춰 통째로 줄어든다(`globals.css`의 `book-frame`·`book-fit`). 70%보다 작아지는 낮은 창에서만 스크롤이 생긴다.
- 한 장에 다 들어가지 않는 글과 참고도는 다음 장의 왼쪽 면부터 이어진다. 실전의 판은 장면의 첫 장에만 놓는다. 오른쪽 면이 비어도 다음 장면은 새 장의 왼쪽 면에서 시작한다. 나누는 규칙은 [book.ts](./book.ts)에 있다. 판 크기나 간격의 클래스를 바꾸면 `book.ts`의 값도 함께 바꾼다.
- 책갈피는 장면마다 하나다. 이어지는 장에서도 같은 책갈피가 켜져 있다.
- 1280px보다 좁으면 면을 나누지 않고 책갈피마다 한 줄로 이어 읽는다.
- 하이라이트는 앞의 장면 3개다. 사범님이 따로 고르는 칸은 없으므로 장면 순서가 곧 하이라이트 순서다.
- 하이라이트와 참고도의 판은 필요한 부분만 잘라 크게 보여 준다([crop.ts](./crop.ts)). 작은 판이거나 수순이 넓게 퍼지면 자르지 않는다.

## 권한

관리자(`admin` 역할)만 만들고 고치고 지운다. 등록 방법은 [회원 역할](../auth/ROLES.md)에 있다.

## 데이터

- 테이블은 `public.reports`다. 권한은 RLS 가 막고, 화면의 없는 페이지 안내는 안내일 뿐이다.
- 본문(`content`)의 모양과 글자 수 상한은 [content.ts](./content.ts)가 정한다.
- 올린 SGF 는 수순과 초기 배치만 남기고 저장한다. 공개되는 데이터라 원본의 주석과 대국자 정보는 버린다. 이름과 결과는 편집 화면의 칸에 옮겨 주므로, 공개 전에 실명을 지운다.
- `content.ts`는 빌드 때 도는 서버 컴포넌트에서도 쓸 수 있게 `@dodagames/go`를 가져오지 않는다. 판을 다루는 코드는 [game.ts](./game.ts)에 두고 클라이언트에서만 쓴다.

## 수요 확인

홈의 기보 리포트 카드에서 "신청하기"를 누르면 기보를 올리고 신청하는 창이 열린다. 실제로 접수하지는 않고, 마지막에 아직 준비 중이라고 알린다. 고른 기보는 브라우저 안에서 형식만 확인하고, 출시 알림을 신청할 때만 보낸다.

거친 단계는 방문 기록으로 익명으로 남는다([analytics](../analytics/README.md)의 `report_apply_*`). 봇이나 팀의 시험 클릭이 섞일 수 있어 `is_internal`과 `app_env`로 거른다.

```sql
select props->>'plan_id' as plan_id, props->>'reports' as reports, kind, props->>'result' as result,
       count(distinct visit_id) as visits
from private.analytics_events
where kind like 'report_apply_%' and app_env = 'production' and not is_internal
group by 1, 2, 3, 4
order by 1, 2, 3, 4;
```

## 출시 알림

신청을 마친 사람 가운데 원하는 사람만 출시 안내를 받을 휴대폰 번호를 남긴다. 이때 고른 상품과 올린 기보(SGF 원문)를 함께 저장한다. 확인하는 규칙은 [launch-alert.ts](./launch-alert.ts), 저장은 `submitLaunchAlert`([api/launch-alert-actions.ts](./api/launch-alert-actions.ts))에 있다.

- `private.report_launch_alerts`에 신청마다 한 줄씩 남는다. 같은 번호가 여러 줄일 수 있다.
- 관리자가 했거나 운영이 아닌 곳에서 온 신청은 `is_internal`이 참이다. 문자를 보낼 때 뺀다.
- 새 신청이 오면 DB 트리거(`private.notify_report_launch_alert`)가 [Slack](../../shared/lib/slack/README.md)으로 고른 상품만 알린다. 번호와 기보는 보내지 않는다.
- 익명 방문 기록과 이어지지 않게 `visit_id`를 담지 않고, 번호를 남겼다는 것도 방문 기록에 남기지 않는다.
- 화면에서는 볼 수 없고 SQL 로만 읽는다. 본인 확인은 하지 않으므로 잘못되거나 남의 번호가 섞일 수 있다. 기보에는 대국자의 실명이 적혀 있을 수 있다.

```sql
select phone, plan_id, reports, agreed_at, sgf
from private.report_launch_alerts
where not is_internal
order by agreed_at;
```

안내 문자는 자동으로 나가지 않는다. 출시하면 번호의 중복을 없애(`select distinct phone … where not is_internal`) 직접 보내고, 보낸 뒤 바로 지운다(`delete from private.report_launch_alerts;`). 보내지 않은 신청도 동의한 지 6개월이 되기 전에 매일 도는 cron 이 기보와 함께 지운다. 지워 달라는 요청을 받으면 그 번호의 줄을 모두 지운다. 모으는 것이나 보관 기간을 바꾸면 신청 창과 개인정보 처리방침의 문구도 함께 바꾼다.

## 운영에 처음 올릴 때

1. 마이그레이션(`20261224023200_reports.sql`, `20261224031042_user_roles.sql`, `20261226123000_report_launch_alerts.sql`, `20261228100000_report_launch_alert_sgf.sql`, `20261228120000_exclude_internal_activity.sql`, `20261228130000_slack_notices.sql`)과 방문 기록의 마이그레이션([analytics](../analytics/README.md))을 운영에 적용한다 (레포 루트의 `docs/LOCAL_DEV.md` §8).
2. 웹을 배포한다.
3. 관리자를 등록한다.
