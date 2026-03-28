'use client';

import { useState } from 'react';
import { Board } from '@dodagames/go';
import { DocumentProvider } from '@yorkie-js/react';

import BoardArea from '@/app/review/_components/BoardArea';
import { ReviewSidebar } from '@/app/review/_components/ReviewSidebar';
import type { Presence } from '@/features/review/presence.type';
import { getRandomColor, getRandomName } from '@/features/review/utils';
import { SidebarInset, SidebarProvider } from '@/shared/components/ui/sidebar';

// `initialPresence` is the initial presence state for each user.
const initialPresence: Presence = {
  cursor: null,
  name: getRandomName(),
  color: getRandomColor(),
};

export default function ReviewPage() {
  const [board] = useState<Board>(() => new Board(19));

  return (
    <SidebarProvider className='h-svh overflow-hidden'>
      <DocumentProvider docKey='test' enableDevtools={false} initialPresence={initialPresence}>
        {/* 메인 영역: 바둑판 중앙 정렬 */}
        <SidebarInset className='flex flex-1 flex-col items-center justify-center p-8'>
          <BoardArea board={board} />
        </SidebarInset>

        <ReviewSidebar />
      </DocumentProvider>
    </SidebarProvider>
  );
}
