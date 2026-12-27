'use client';

import { useEffect, useEffectEvent, useRef } from 'react';

import type { TrackInput } from '@/features/analytics/analytics.type';
import { track } from '@/features/analytics/track';

/** 화면이 열린 것을 한 번 기록한다. 이벤트 핸들러가 없는 화면에 둔다. 값이 바뀌어도 다시 기록하지 않는다 */
export function TrackOnMount({ event }: { event: TrackInput }) {
  const isTrackedRef = useRef(false);

  const trackOnce = useEffectEvent(() => {
    if (isTrackedRef.current) return;

    isTrackedRef.current = true;
    track(event);
  });

  useEffect(() => trackOnce(), []);

  return null;
}
