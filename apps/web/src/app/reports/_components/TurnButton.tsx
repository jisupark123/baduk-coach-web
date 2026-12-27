import { ChevronLeft, ChevronRight } from 'lucide-react';

import { cn } from '@/shared/utils/css';

type TurnButtonProps = { to: 'prev' | 'next'; disabled: boolean; onClick: () => void; className?: string };

/** 한 장 넘기는 둥근 화살표 버튼 */
export function TurnButton({ to, disabled, onClick, className }: TurnButtonProps) {
  const isPrev = to === 'prev';
  const Icon = isPrev ? ChevronLeft : ChevronRight;

  return (
    <button
      type='button'
      aria-label={isPrev ? '이전 장' : '다음 장'}
      aria-keyshortcuts={isPrev ? 'ArrowLeft' : 'ArrowRight'}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex size-13 shrink-0 cursor-pointer items-center justify-center rounded-full border border-stone-400 bg-stone-50 text-stone-900 outline-none hover:border-stone-600 hover:bg-white focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-35',
        className,
      )}
    >
      <Icon aria-hidden className='size-6' />
    </button>
  );
}
