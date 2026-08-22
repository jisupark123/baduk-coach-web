'use client';

import { useState, type ReactNode } from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';

import { Button } from '@/shared/components/ui/button';

/**
 * 복기실 화면 골격. 사이드바를 접었다 펼 수 있게 하려고 클라이언트 경계를 여기 하나만 둔다.
 *
 * 반상과 사이드바는 서버 컴포넌트 그대로 넘어온다 — 접힘 상태만 이 컴포넌트가 들고 있으면
 * 안쪽 트리를 클라이언트로 끌어올릴 이유가 없다.
 *
 * 토글 버튼은 접힘 여부와 무관하게 항상 우상단 같은 자리에 있다. 사이드바 머리줄의
 * 아바타 스택은 왼쪽 정렬이라 겹치지 않는다.
 */
export function RoomShell({ board, sidebar }: { board: ReactNode; sidebar: ReactNode }) {
  const [open, setOpen] = useState(true);

  return (
    <div className='relative flex h-svh overflow-hidden bg-background text-foreground'>
      {/* 반상. 판 전체가 SGF 드롭 영역이기도 하다 */}
      <main className='flex flex-1 items-center justify-center p-8'>{board}</main>

      {open && sidebar}

      <Button
        variant='ghost'
        size='icon'
        aria-label={open ? '사이드바 닫기' : '사이드바 열기'}
        title={open ? '사이드바 닫기' : '사이드바 열기'}
        onClick={() => setOpen((previous) => !previous)}
        className='absolute top-3 right-3 z-20 text-muted-foreground hover:text-foreground'
      >
        {open ? <PanelRightClose className='size-5' /> : <PanelRightOpen className='size-5' />}
      </Button>
    </div>
  );
}
