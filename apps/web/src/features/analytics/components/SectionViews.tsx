'use client';

import { useEffect } from 'react';

import type { HomeSection } from '@/features/analytics/events/home.type';
import { track } from '@/features/analytics/track';

/** 링크로 건너뛸 때 스쳐 지나간 구역은 세지 않는다 */
const MIN_VIEW_MS = 1000;

const SECTIONS: readonly HomeSection[] = [
  'lesson',
  'report',
  'teachers',
  'lesson-price',
  'report-price',
  'apply',
  'faq',
];

/** 홈의 어느 구역까지 읽었는지 기록한다. UI 는 없다 */
export function SectionViews() {
  useEffect(() => {
    const timers = new Map<Element, ReturnType<typeof setTimeout>>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          clearTimeout(timers.get(target));
          if (!isIntersecting) continue;

          timers.set(
            target,
            setTimeout(() => {
              observer.unobserve(target);
              track({ kind: 'home_section_viewed', props: { section: target.id as HomeSection } });
            }, MIN_VIEW_MS),
          );
        }
      },
      // 화면 가운데 선에 걸린 구역만 본다. 화면보다 긴 구역도 있어 보이는 비율로는 정할 수 없다
      { rootMargin: '-50% 0px -50% 0px' },
    );

    for (const id of SECTIONS) {
      const element = document.getElementById(id);

      if (element) observer.observe(element);
    }

    return () => {
      observer.disconnect();
      timers.forEach((timer) => clearTimeout(timer));
    };
  }, []);

  return null;
}
