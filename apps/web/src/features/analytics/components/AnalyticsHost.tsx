'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

import { markAdminVisit } from '@/features/analytics/admin-visit';
import { trackLoginReturn } from '@/features/analytics/login';
import { startPageView } from '@/features/analytics/page-view';
import { isAdminPath, isAuthPath, routePath } from '@/features/analytics/route-path';
import { startAnalyticsSync } from '@/features/analytics/sync';
import { track } from '@/features/analytics/track';
import { claimVisitStart, readTrafficSource } from '@/features/analytics/visit';

/** 방문과 화면 이동을 기록하고 전송을 돌린다. 앱에 하나만 둔다. UI 는 없다 */
export function AnalyticsHost() {
  const pathname = usePathname();

  useEffect(() => startAnalyticsSync(), []);

  useEffect(() => {
    if (claimVisitStart()) {
      track({ kind: 'visit_started', props: readTrafficSource(document.referrer, window.location.search) });
    }

    markAdminVisit().catch(() => undefined);
    trackLoginReturn().catch(() => undefined);
  }, []);

  useEffect(
    () => (isAdminPath(pathname) || isAuthPath(pathname) ? undefined : startPageView(routePath(pathname))),
    [pathname],
  );

  return null;
}
