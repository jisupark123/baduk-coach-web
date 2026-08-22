'use client';

import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from 'lucide-react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

/** 앱이 다크 고정이라 테마 스위처(next-themes) 없이 dark 로 못박는다. */
const Toaster = ({ ...props }: ToasterProps) => (
  <Sonner
    theme='dark'
    className='group'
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
