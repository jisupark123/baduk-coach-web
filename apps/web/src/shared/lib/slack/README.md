# Slack 알림

| 채널       | 무엇을 보내나                                     | 웹훅 주소를 두는 곳                                                              |
| ---------- | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| 신청 알림  | 무료 상담 신청, 수업 변경·취소·환불 요청          | Vercel `CONSULT_SLACK_WEBHOOK_URL`                                               |
| event-logs | 기보 리포트 출시 알림 신청, 방문 기록의 하루 요약 | Vercel `EVENT_LOG_SLACK_WEBHOOK_URL`, 운영 DB 의 Vault `event_log_slack_webhook` |
| error-logs | 위 신청과 요청을 저장하지 못한 것                 | Vercel `ERROR_LOG_SLACK_WEBHOOK_URL`                                             |

- 웹훅 주소는 비밀값이다. `NEXT_PUBLIC_`을 붙이거나 커밋하지 않는다.
- 이름, 전화번호, 기보는 보내지 않는다. 방문자가 적은 값은 [escape.ts](./escape.ts)를 거친다.
- **손님의 행동만 보낸다.** 운영 주소([env.ts](../../../features/analytics/env.ts))가 아닌 곳에서 왔거나 관리자로 로그인한 사람이 한 것은 [notify.ts](./notify.ts)가 거른다. 저장 실패 알림도 같다. 판정은 `isInternalRequest`([internal-request.ts](../../../features/auth/api/internal-request.ts))가 하고, 확인하지 못하면 보낸다. 관리자가 로그아웃하고 신청하면 알아보지 못한다.
- 값이 없거나 전송에 실패해도 신청은 저장되고, 서버 로그에만 남는다.
- 사이트가 멈춰 서버 액션까지 오지 못한 신청은 error-logs 로도 알 수 없다.

하루 요약은 웹이 아니라 DB 가 보낸다([방문 기록](../../../features/analytics/README.md)). 운영 DB 의 SQL Editor 에서 한 번 넣는다.

```sql
select vault.create_secret('<event-logs 웹훅 주소>', 'event_log_slack_webhook');
-- 바로 한 번 보내 확인하기
select private.send_analytics_daily_summary();
```
