# Slack 알림

웹에는 서버가 없어 **DB 가 보낸다.** 웹훅 주소는 운영 DB 의 Vault 에만 둔다.

| 채널       | 무엇을 보내나                                     | Vault 이름                |
| ---------- | ------------------------------------------------- | ------------------------- |
| 신청 알림  | 무료 상담 신청, 수업 변경·취소·환불 요청          | `request_slack_webhook`   |
| event-logs | 기보 리포트 출시 알림 신청, 방문 기록의 하루 요약 | `event_log_slack_webhook` |
| error-logs | 위 신청과 요청을 저장하지 못한 것                 | `error_log_slack_webhook` |

- 웹훅 주소는 비밀값이다. 웹의 환경변수에 넣거나 커밋하지 않는다. 웹의 환경변수는 빌드 결과에 담겨 누구나 볼 수 있다.
- 신청과 요청은 저장될 때 트리거가 알린다(`private.notify_slack`). 저장하지 못한 것은 브라우저가 [report-save-failure.ts](./report-save-failure.ts)로 알리고, 종류와 오류 코드만 보낸다. 누구나 부를 수 있는 함수라 한 시간에 10번까지만 나간다.
- 이름, 전화번호, 기보는 보내지 않는다. 방문자가 적은 값은 `private.escape_slack`을 거친다.
- **손님의 행동만 보낸다.** 운영 주소가 아닌 곳에서 왔거나 관리자로 로그인한 사람이 한 것은 `private.is_internal_request`가 거른다. 저장 실패 알림도 같다. 출처를 모르면 보낸다. 관리자가 로그아웃하고 신청하면 알아보지 못한다.
- 운영 주소는 DB 의 `private.is_production_origin`과 웹의 [env.ts](../../../features/analytics/env.ts)에 따로 적혀 있다. 도메인을 바꾸면 둘 다 고친다.
- 웹훅 주소가 없거나 전송에 실패해도 신청은 저장된다. 그래서 관리 화면도 함께 확인한다.
- DB 에 닿지 못한 신청(손님의 인터넷이 끊김, Supabase 가 멈춤)은 error-logs 로도 알 수 없다.

## 웹훅 주소 넣기

운영 DB 의 SQL Editor 에서 채널마다 한 번 실행한다. 이미 있는 이름이면 오류가 난다.

```sql
select vault.create_secret('<신청 알림 웹훅 주소>', 'request_slack_webhook');
select vault.create_secret('<event-logs 웹훅 주소>', 'event_log_slack_webhook');
select vault.create_secret('<error-logs 웹훅 주소>', 'error_log_slack_webhook');
-- 하루 요약을 바로 한 번 보내 확인하기
select private.send_analytics_daily_summary();
```

들어 있는 이름과, 최근에 보낸 결과(200 이 성공)는 이렇게 본다.

```sql
select name from vault.secrets;
select status_code, error_msg, created from net._http_response order by created desc limit 10;
```
