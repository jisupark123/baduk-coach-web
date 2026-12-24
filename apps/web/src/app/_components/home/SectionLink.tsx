'use client';

import type { ComponentProps } from 'react';
import Link from 'next/link';

type SectionLinkProps = Omit<ComponentProps<typeof Link>, 'href' | 'onNavigate'> & {
  /** 같은 페이지 안에서 이동할 요소의 id */
  sectionId: string;
};

/**
 * 같은 페이지의 구역으로 스크롤하는 링크.
 *
 * `Link` 는 주소의 해시가 이미 같으면 다시 스크롤하지 않는다 — 한 번 이동한 뒤 위로 올라가 또 눌러도 움직이도록 직접 스크롤한다.
 * 부드럽게 움직일지는 globals.css 의 `scroll-behavior` 가 정한다.
 */
export function SectionLink({ sectionId, ...props }: SectionLinkProps) {
  return (
    <Link {...props} href={`#${sectionId}`} onNavigate={() => document.getElementById(sectionId)?.scrollIntoView()} />
  );
}
