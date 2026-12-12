'use client';

import { useState, type ReactNode } from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';

import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/css';

/**
 * 복기실 화면 골격. 사이드바를 접었다 펼 수 있게 하려고 클라이언트 경계를 여기 하나만 둔다.
 *
 * 반상과 사이드바는 서버 컴포넌트 그대로 넘어온다 — 접힘 상태만 이 컴포넌트가 들고 있으면
 * 안쪽 트리를 클라이언트로 끌어올릴 이유가 없다.
 *
 * 토글 버튼은 접힘 여부와 무관하게 항상 우상단 같은 자리에 있다. 사이드바 머리줄의
 * 아바타 스택은 왼쪽 정렬이라 겹치지 않는다.
 *
 * 모바일 세로(md 미만 · portrait)는 위에 반상, 아래에 독립 스크롤 사이드바를 쌓는다. 이때는 토글이
 * 없으므로 접힘 상태여도 사이드바를 보여 준다 — 조건부 렌더가 아니라 className 으로 숨겨서
 * 접었다 펴도 사이드바 안의 상태가 보존된다. 그 외(md 이상 · 가로)는 오른쪽 w-80 사이드바다.
 */
export function RoomShell({ board, hint, sidebar }: { board: ReactNode; hint: ReactNode; sidebar: ReactNode }) {
  const [open, setOpen] = useState(true);

  return (
    <div className='relative flex h-svh flex-col overflow-hidden bg-background text-foreground md:flex-row landscape:flex-row'>
      {/* 반상. 판 전체가 SGF 드롭 영역이기도 하다. 판을 최대한 키우려고 바깥 여백은 p-2 만 둔다 (BoardStage 의 max-w 계산과 맞물린다) */}
      <main className='flex shrink-0 flex-col items-center justify-center gap-1 p-2 md:min-w-0 md:flex-1 landscape:min-w-0 landscape:flex-1'>
        {board}
        {hint}
      </main>

      <div
        className={cn(
          'min-h-0 flex-1 flex-col border-t border-border bg-card md:w-80 md:flex-none md:shrink-0 md:border-t-0 md:border-l landscape:w-80 landscape:flex-none landscape:shrink-0 landscape:border-t-0 landscape:border-l',
          open ? 'flex' : 'hidden portrait:max-md:flex',
        )}
      >
        {sidebar}
      </div>

      <Button
        variant='ghost'
        size='icon'
        aria-label={open ? '사이드바 닫기' : '사이드바 열기'}
        title={open ? '사이드바 닫기' : '사이드바 열기'}
        onClick={() => setOpen((previous) => !previous)}
        className='absolute top-3 right-3 z-20 text-muted-foreground hover:text-foreground portrait:max-md:hidden'
      >
        {open ? <PanelRightClose className='size-5' /> : <PanelRightOpen className='size-5' />}
      </Button>
    </div>
  );
}
