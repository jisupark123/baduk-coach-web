# 무료 상담 신청

홈의 신청 양식(`ConsultForm`)에서 이름과 전화번호, 선택 항목을 받는다. 확인하고 다듬는 규칙은 [consult.ts](./consult.ts)에 있다.

1. 브라우저가 `submitConsult`([api/actions.ts](./api/actions.ts))로 `public.consult_requests`에 저장한다.
2. 저장되면 DB 트리거(`private.notify_consult_request`)가 Slack 으로 새 신청이 왔다고 알린다. 이름과 전화번호를 뺀 신청 내용과 신청 내역 화면으로 가는 링크를 담는다. 직접 적는 칸에 신청자가 연락처를 적으면 그대로 나간다.
3. 관리자가 `/admin/consults`에서 보고 지운다.

방문자는 넣기만 할 수 있고, 읽고 지우는 것은 RLS 가 관리자에게만 연다. 본인 확인과 횟수 제한은 없어 장난 신청이나 같은 사람의 신청이 여러 번 들어올 수 있다.

## 알림

채널과 웹훅 주소를 두는 곳은 [Slack 알림](../../shared/lib/slack/README.md)에 있다. 저장하지 못하면 오류 채널로 알린다.

## 보관

신청 양식과 개인정보 처리방침에 6개월 동안 보관한다고 알린다. **자동으로 지우는 작업은 아직 없다.** 만들기 전까지는 6개월이 지난 신청을 직접 지운다. 같은 신청의 Slack 알림 메시지도 함께 지운다.

```sql
delete from public.consult_requests where created_at < now() - interval '6 months';
```

보관 기간을 바꾸면 신청 양식과 개인정보 처리방침의 문구도 함께 바꾼다.

## 운영에 처음 올릴 때

1. 마이그레이션(`20261226150000_consult_requests.sql`, `20261228130000_slack_notices.sql`)을 운영에 적용한다 (레포 루트의 `docs/LOCAL_DEV.md` §8).
2. 운영 DB 의 Vault 에 Slack 웹훅 주소를 넣는다([Slack 알림](../../shared/lib/slack/README.md)).
3. 웹을 배포한다.
