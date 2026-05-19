import { MousePointer2 } from 'lucide-react';

import type { CursorState } from '@/features/review/hooks/useMousePresence';

type Props = {
  cursors: Record<string, CursorState>;
};

export function RemoteCursors({ cursors }: Props) {
  return (
    <>
      {Object.entries(cursors)
        .filter(([, state]) => !state.isLocal)
        .map(([userId, state]) => (
          <div
            key={userId}
            className='pointer-events-none absolute z-50'
            style={{
              left: `${state.current.x * 100}%`,
              top: `${state.current.y * 100}%`,
              transform: 'translate(-20%, -24%)',
              color: state.color,
            }}
          >
            <MousePointer2 size={20} fill='currentColor' stroke='white' strokeWidth={1} />
            <span
              className='absolute top-4 left-4 flex h-5 w-5 items-center justify-center rounded-sm text-xs font-normal text-white shadow-sm'
              style={{ backgroundColor: state.color }}
            >
              {state.name[0].toUpperCase()}
            </span>
          </div>
        ))}
    </>
  );
}
