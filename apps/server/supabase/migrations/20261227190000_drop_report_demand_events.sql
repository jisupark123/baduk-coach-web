-- 기보 리포트 신청 창의 단계는 방문 기록(private.analytics_events 의 report_apply_*)으로 남긴다.
-- 정책과 권한은 테이블과 함께 사라진다.
drop table public.report_demand_events;
