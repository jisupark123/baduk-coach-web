import type { ReactNode } from 'react';

import { ScreenFrame, type ScreenTheme } from '@/shared/components/ScreenFrame';

type StatusScreenProps = {
  theme: ScreenTheme;
  /** 원형 배경 안에 들어갈 아이콘. 색·애니메이션은 화면마다 달라서 클래스까지 호출부가 정한다 (`size-9` 권장) */
  icon: ReactNode;
  title: ReactNode;
  description: ReactNode;
  /** 아래쪽 버튼 영역. 버튼이 여럿이면 호출부가 감싸서 넘긴다 */
  actions: ReactNode;
  /** e2e 가 어느 상태 화면인지 가리는 `data-testid` */
  testId?: string;
};

/**
 * 화면 전체를 쓰는 상태 안내(오류 · 찾을 수 없음 · 대기 등).
 * 가운데 정렬된 원형 아이콘 + 제목 + 설명 + 버튼 레이아웃을 한곳에 둬서 상태 화면끼리 모양이 어긋나지 않게 한다.
 */
export function StatusScreen({ theme, icon, title, description, actions, testId }: StatusScreenProps) {
  return (
    <ScreenFrame theme={theme} testId={testId}>
      <div className='flex flex-col items-center gap-6 text-center'>
        <span className='flex size-20 items-center justify-center rounded-full bg-muted'>{icon}</span>
        <div className='flex flex-col gap-1'>
          <h1 className='text-xl font-bold'>{title}</h1>
          <p className='text-sm text-muted-foreground'>{description}</p>
        </div>
        {actions}
      </div>
    </ScreenFrame>
  );
}
