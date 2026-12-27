import { Suspense } from 'react';
import type { Metadata } from 'next';

import { RoomLoading } from '@/app/rooms/_components/RoomLoading';
import { RoomScreen } from '@/app/rooms/_components/RoomScreen';

export const metadata: Metadata = { title: '복기실 | 다음 한 수', robots: { index: false } };

/** 복기실 — `/rooms?id=<방 ID>` (shared/utils/paths.ts) */
export default function RoomPage() {
  return (
    <Suspense fallback={<RoomLoading />}>
      <RoomScreen />
    </Suspense>
  );
}
