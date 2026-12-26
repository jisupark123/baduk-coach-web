'use client';

import { useTransition, type ReactNode } from 'react';
import { Eye, GitBranch, X } from 'lucide-react';
import { toast } from 'sonner';

import { setRoomEditMode } from '@/features/rooms/api/actions';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { useVariation } from '@/features/rooms/variation/VariationProvider';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/css';

/**
 * 판 모드 버튼 하나. 켜지면 버튼을 채우지 않고 색 테두리 + 상태 점으로만 가볍게 알린다.
 * 다시 눌러 끌 수 있으면(`dismissible`) 오른쪽 끝에 ✕ 를 붙인다 — 필터 칩처럼 "✕ = 끄기" 로 읽힌다.
 * ✕ 는 장식이고 버튼 어디를 눌러도 같은 동작이다.
 *
 * 끌 수 없는 켜짐(참가자에게 보이는 보기 전용 등)은 ✕ 없이 다른 비활성 버튼처럼 흐리게 보인다 —
 * 켜져 있다는 사실은 테두리 · 상태 점과 반상 배지가 알린다.
 */
function ModeButton({
  testId,
  active,
  dismissible,
  disabled,
  icon,
  label,
  tooltip,
  activeClassName,
  dotClassName,
  onClick,
}: {
  testId: string;
  active: boolean;
  dismissible: boolean;
  disabled: boolean;
  icon: ReactNode;
  label: string;
  /** 호버 시 브라우저 기본 툴팁(title) */
  tooltip: string;
  /** 켜졌을 때의 테두리 색 */
  activeClassName: string;
  /** 켜졌을 때의 상태 점 색 */
  dotClassName: string;
  onClick: () => void;
}) {
  const showDismiss = active && dismissible;

  return (
    // 툴팁은 감싸는 요소에 단다 — 비활성 버튼은 pointer-events 가 꺼져 버튼 자신의 title 이 뜨지 않는다
    <span title={tooltip} className='flex'>
      <Button
        data-testid={testId}
        size='sm'
        variant='secondary'
        disabled={disabled}
        aria-pressed={active}
        aria-label={showDismiss ? `${label} 켜짐, 누르면 끕니다` : undefined}
        onClick={onClick}
        className={cn(
          'group relative h-9 w-full rounded-xl',
          active && ['ring-1 ring-inset', activeClassName],
          showDismiss && 'pr-10',
        )}
      >
        {active ? <span aria-hidden className={cn('size-2 rounded-full', dotClassName)} /> : icon}
        {label}
        {showDismiss && (
          <span
            aria-hidden
            className='absolute inset-y-0 right-0 flex w-8 items-center justify-center rounded-r-xl border-l border-border text-muted-foreground transition-colors group-hover:bg-foreground/10 group-hover:text-foreground'
          >
            <X className='size-3.5' />
          </span>
        )}
      </Button>
    </span>
  );
}

/**
 * 판 모드 — 보기 전용 · 놓아보기.
 *
 * 판은 기본이 착수다. 두 버튼은 "판 클릭이 무엇을 하는가"를 바꾸는 한 묶음이라 나란히 둔다.
 * - 보기 전용: `rooms.edit_mode` 를 끈 상태. 판 클릭이 수순 넘기기가 된다. **방장만** 바꾼다.
 * - 놓아보기: 방 전체가 함께 들어가는 **공유 분기**. 누가 켜면 모두의 화면이 분기로 넘어가고,
 *   누가 끄면 모두가 원본으로 돌아온다. 분기는 휴발성이라 끄는 순간 통째로 사라진다.
 *
 * 보기 전용 중에도 놓아보기는 열 수 있다 — 분기는 원본을 건드리지 않는다.
 * 놓아보기 중에는 보기 전용 버튼만 막는다. 놓아보기를 끝내면 들어가기 전의 보기 전용 상태로 그대로 돌아온다.
 */
export function BoardModeTools() {
  const { roomId, room, isOwner, canPlay, patchRoom, syncRoom } = useRoomState();
  const { isActive, enter, exit, isPending: isVariationPending } = useVariation();
  const [isViewOnlyPending, startTransition] = useTransition();

  const viewOnly = !room.editMode;

  const toggleViewOnly = () => {
    const nextEditMode = viewOnly;

    patchRoom({ editMode: nextEditMode }); // 낙관적 — 방장 본인 화면부터 바꾼다

    startTransition(async () => {
      const result = await setRoomEditMode(roomId, nextEditMode);

      if (result.ok) return;

      await syncRoom();
      toast.error('보기 전용을 바꾸지 못했습니다.');
    });
  };

  // 놓아보기 중에는 보기 전용을 바꾸지 않는다. 놓아보기는 보기 전용과 무관하게 열고 닫을 수 있다
  const viewOnlyDisabled = !isOwner || !canPlay || isActive || isViewOnlyPending;
  const variationDisabled = !canPlay || isVariationPending;

  // 비활성일 때는 왜 못 누르는지까지 알려 준다
  const viewOnlyTooltip = [
    '판을 눌러도 착수하지 않고 수순만 넘깁니다.',
    !isOwner && '방장만 바꿀 수 있습니다.',
    isOwner && isActive && '놓아보기 중에는 바꿀 수 없습니다.',
  ]
    .filter(Boolean)
    .join(' ');
  const variationTooltip = '원본 기보는 그대로 두고 모두 함께 참고도를 두어 봅니다. 끝내면 원본 수순으로 돌아옵니다.';

  return (
    <div className='grid grid-cols-2 gap-2 border-b border-border p-4'>
      <ModeButton
        testId='view-only-toggle'
        active={viewOnly}
        // 보기 전용은 방장만 끌 수 있다. 참가자에게는 ✕ 없이 상태만 보인다
        dismissible={isOwner && canPlay}
        disabled={viewOnlyDisabled}
        icon={<Eye className='size-4' />}
        label='보기 전용'
        tooltip={viewOnlyTooltip}
        activeClassName='ring-zinc-500'
        dotClassName='bg-zinc-400'
        onClick={toggleViewOnly}
      />

      <ModeButton
        testId='variation-toggle'
        active={isActive}
        dismissible={canPlay}
        disabled={variationDisabled}
        icon={<GitBranch className='size-4' />}
        label='놓아보기'
        tooltip={variationTooltip}
        activeClassName='ring-red-500/70'
        dotClassName='bg-red-500'
        onClick={isActive ? exit : () => enter()}
      />
    </div>
  );
}
