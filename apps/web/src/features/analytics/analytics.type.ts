import type { AuthEventProps } from '@/features/analytics/events/auth.type';
import type { HomeEventProps } from '@/features/analytics/events/home.type';
import type { ReportEventProps } from '@/features/analytics/events/report.type';
import type { RequestEventProps } from '@/features/analytics/events/request.type';
import type { RoomEventProps } from '@/features/analytics/events/room.type';
import type { VisitEventProps } from '@/features/analytics/events/visit.type';

/**
 * 이벤트 계약의 단일 출처. DB 는 kind 와 props 의 뜻을 모르므로 이 타입만이 잘못된 기록을 막는다.
 *
 * - `track()` 을 부르는 곳에서 `as` 로 맞추지 않는다. 필요하면 배선이 틀린 것이다.
 * - props 의 키는 snake_case 다. 그대로 JSON 으로 저장돼 분석 쿼리에서 쓰는 이름이 된다.
 * - 값의 뜻을 바꿀 때 이름을 다시 쓰지 않는다. 옛 기록과 새 기록이 한 값에 섞인다.
 * - 누구인지 알 수 있는 값과 방문자가 적은 글은 싣지 않는다.
 */
export type AnalyticsEventPropsMap = VisitEventProps &
  HomeEventProps &
  RequestEventProps &
  ReportEventProps &
  AuthEventProps &
  RoomEventProps;

export type AnalyticsKind = keyof AnalyticsEventPropsMap;

/** kind 마다 props 의 모양이 정해진 `track()` 의 입력 */
export type TrackInput = { [K in AnalyticsKind]: { kind: K; props: AnalyticsEventPropsMap[K] } }[AnalyticsKind];

export type AppEnv = 'development' | 'preview' | 'production';

/** 보내는 기록 하나. 키는 DB 의 열 이름과 같다 (private.analytics_events) */
export type WireAnalyticsEvent = {
  /** 다시 보내도 한 번만 남게 하는 키. `track()` 에서 정하고 바꾸지 않는다 */
  id: string;
  visit_id: string;
  kind: AnalyticsKind;
  /** 화면의 주소 모양 (route-path.ts) */
  path: string;
  props: AnalyticsEventPropsMap[AnalyticsKind];
  client_at: string;
  app_env: AppEnv;
  device: 'mobile' | 'desktop';
  is_internal: boolean;
};
