# 무료 상담 신청

홈의 신청 양식(`ConsultForm`)에서 이름과 전화번호, 선택 항목을 받는다. 확인하고 다듬는 규칙은 [consult.ts](./consult.ts)에 있다.

1. 서버 액션 `submitConsult`([api/actions.ts](./api/actions.ts))가 `public.consult_requests`에 저장한다.
2. 응답한 뒤에 Slack 으로 새 신청이 왔다고 알린다([api/notify.ts](./api/notify.ts)). 이름과 전화번호를 뺀 신청 내용과 신청 내역 화면으로 가는 링크를 담는다([message.ts](./message.ts)). 직접 적는 칸에 신청자가 연락처를 적으면 그대로 나간다.
3. 관리자가 `/admin/consults`에서 보고 지운다.

방문자는 넣기만 할 수 있고, 읽고 지우는 것은 RLS 가 관리자에게만 연다. 본인 확인과 횟수 제한은 없어 장난 신청이나 같은 사람의 신청이 여러 번 들어올 수 있다.

## 알림

`CONSULT_SLACK_WEBHOOK_URL`에 Slack Incoming Webhook 주소를 넣는다. 서버에서만 읽는 비밀값이므로 `NEXT_PUBLIC_`을 붙이거나 커밋하지 않는다. 개발 서버(`pnpm dev`)와 e2e 에서는 값이 있어도 보내지 않는다. 배포용 빌드(`pnpm build` 후 `pnpm start`, Vercel Preview)는 값이 있으면 보내므로, Vercel 에는 Production 에만 넣는다.

값이 없거나 전송에 실패해도 신청은 저장되고, 서버 로그에만 남는다.

## 보관

신청 양식과 개인정보 처리방침에 6개월 동안 보관한다고 알린다. **자동으로 지우는 작업은 아직 없다.** 만들기 전까지는 6개월이 지난 신청을 직접 지운다. 같은 신청의 Slack 알림 메시지도 함께 지운다.

```sql
delete from public.consult_requests where created_at < now() - interval '6 months';
```

보관 기간을 바꾸면 신청 양식과 개인정보 처리방침의 문구도 함께 바꾼다.

## 운영에 처음 올릴 때

1. 마이그레이션(`20261226150000_consult_requests.sql`)을 운영에 적용한다 (레포 루트의 `docs/LOCAL_DEV.md` §8).
2. Vercel 의 Production 환경변수에 `CONSULT_SLACK_WEBHOOK_URL`을 넣는다.
3. 웹을 배포한다.
