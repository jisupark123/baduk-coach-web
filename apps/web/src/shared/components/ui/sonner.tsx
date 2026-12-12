'use client';

import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from 'lucide-react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

/**
 * 앱이 다크 고정이라 테마 스위처(next-themes) 없이 dark 로 못박는다.
 *
 * 여러 토스트가 겹치면 뒤에 숨기지 않고 위아래로 쌓아 모두 보여 준다(`expand`) — 입장 요청처럼 버튼이 달린 토스트가
 * 다른 토스트 뒤에 가려지면 누를 수 없다.
 */
const Toaster = ({ ...props }: ToasterProps) => (
  <Sonner
    theme='dark'
    className='group'
    expand
    visibleToasts={5}
    icons={{
      success: <CircleCheckIcon className='size-4' />,
      info: <InfoIcon className='size-4' />,
      warning: <TriangleAlertIcon className='size-4' />,
      error: <OctagonXIcon className='size-4' />,
      loading: <Loader2Icon className='size-4 animate-spin' />,
    }}
    style={
      {
        '--normal-bg': 'var(--popover)',
        '--normal-text': 'var(--popover-foreground)',
        '--normal-border': 'var(--border)',
        '--border-radius': 'var(--radius)',
      } as React.CSSProperties
    }
    {...props}
  />
);

export { Toaster };
