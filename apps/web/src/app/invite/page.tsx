import { Suspense } from 'react';
import type { Metadata } from 'next';

import { InviteScreen } from '@/app/invite/_components/InviteScreen';

export const metadata: Metadata = {
  title: '복기실 초대 | 다음 한 수',
  // 검색에는 나오지 않고, 메신저에 초대 링크를 붙였을 때 보인다
  description: '복기실에 초대받았어요.',
  robots: { index: false },
};

/** 초대 링크 진입점 — `/invite?token=<초대 토큰>` (shared/utils/paths.ts) */
export default function InvitePage() {
  return (
    <Suspense fallback={<div className='min-h-svh bg-background' />}>
      <InviteScreen />
    </Suspense>
  );
}
