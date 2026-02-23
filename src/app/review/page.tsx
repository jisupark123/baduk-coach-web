'use client';

import { useState } from 'react';
import { Board } from '@dodagames/go';
import { DocumentProvider } from '@yorkie-js/react';

import BoardArea from '@/app/review/_components/BoardArea';
import { ProfileStack } from '@/app/review/_components/ProfileStack';
import type { Presence } from '@/features/presence/presence.type';
import { getRandomColor, getRandomName } from '@/features/presence/utils';
import { Sidebar, SidebarContent, SidebarInset, SidebarProvider } from '@/shared/components/ui/sidebar';

// `initialPresence` is the initial presence state for each user.
const initialPresence: Presence = {
  cursor: null,
  name: getRandomName(),
  color: getRandomColor(),
};

export default function ReviewPage() {
  const [board] = useState<Board>(() => new Board(19));

  return (
    <SidebarProvider>
      {/* 메인 영역: 바둑판 중앙 정렬 */}
      <SidebarInset className='flex flex-1 flex-col items-center justify-center p-8'>
        <DocumentProvider docKey='test' enableDevtools={false} initialPresence={initialPresence}>
          <div className='mb-4 flex w-full max-w-[700px] justify-end'>
            <ProfileStack />
          </div>
          <BoardArea board={board} />
        </DocumentProvider>
      </SidebarInset>

      {/* 우측 사이드바 (내용 비움) */}
      <Sidebar side='right'>
        <SidebarContent />
      </Sidebar>
    </SidebarProvider>
  );
}
