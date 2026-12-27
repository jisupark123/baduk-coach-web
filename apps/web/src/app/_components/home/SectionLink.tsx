'use client';

import type { ComponentProps } from 'react';
import Link from 'next/link';

import type { SectionLinkPlace } from '@/features/analytics/events/home.type';
import { track } from '@/features/analytics/track';

type SectionLinkProps = Omit<ComponentProps<typeof Link>, 'href' | 'onNavigate'> & {
  /** 같은 페이지 안에서 이동할 요소의 id */
  sectionId: string;
  /** 링크가 놓인 자리. 누른 것을 이 이름으로 기록한다. 부르는 쪽이 따로 기록하면 넘기지 않는다 */
  place?: SectionLinkPlace;
};

/**
 * 같은 페이지의 구역으로 스크롤하는 링크.
 *
 * `Link` 는 주소의 해시가 이미 같으면 다시 스크롤하지 않는다 — 한 번 이동한 뒤 위로 올라가 또 눌러도 움직이도록 직접 스크롤한다.
 * 부드럽게 움직일지는 globals.css 의 `scroll-behavior` 가 정한다.
 */
export function SectionLink({ sectionId, place, ...props }: SectionLinkProps) {
  return (
    <Link
      {...props}
      href={`#${sectionId}`}
      onNavigate={() => {
        document.getElementById(sectionId)?.scrollIntoView();
        if (place) track({ kind: 'section_link_clicked', props: { place, target: sectionId } });
      }}
    />
  );
}
