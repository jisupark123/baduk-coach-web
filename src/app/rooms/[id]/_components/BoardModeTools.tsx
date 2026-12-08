'use client';

import { useTransition, type ReactNode } from 'react';
import { Eye, GitBranch, X } from 'lucide-react';
import { toast } from 'sonner';

import { setRoomEditMode } from '@/features/rooms/api/actions';
import { isModeConflict } from '@/features/rooms/mode';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import type { RoomMemberWithProfile } from '@/features/rooms/types';
import { useVariation } from '@/features/rooms/variation/VariationProvider';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/css';

/** 버튼 아래 한 줄 안내 — 지금 판을 누르면 무슨 일이 일어나는지 */
function modeCaption({
  isActive,
  canPlay,
  viewOnly,
  isOwner,
  starterName,
}: {
  isActive: boolean;
  canPlay: boolean;
  viewOnly: boolean;
  isOwner: boolean;
  starterName: string | undefined;
}) {
  if (isActive) {
    const who = `${starterName ?? '누군가'}님이 시작한 놓아보기입니다.`;

    return canPlay ? `${who} 다시 누르면 끝나고 원본 수순으로 돌아갑니다.` : who;
  }

  if (!canPlay) return '지금은 판을 볼 수만 있습니다.';

  if (viewOnly) {
    return isOwner
      ? '판을 누르면 수순을 넘깁니다. 다시 누르면 보기 전용이 해제됩니다.'
      : '방장이 보기 전용으로 설정했습니다. 판을 누르면 수순을 넘깁니다.';
  }

  return '판을 누르면 착수합니다. 원본을 남기고 검토하려면 놓아보기를 쓰세요.';
}

/**
 * 판 모드 버튼 하나. 켜지면 버튼을 채우지 않고 색 테두리 + 상태 점으로만 가볍게 알린다.
 * 다시 눌러 끌 수 있으면(`dismissible`) 오른쪽 끝에 ✕ 를 붙인다 — 필터 칩처럼 "✕ = 끄기" 로 읽힌다.
 * ✕ 는 장식이고 버튼 어디를 눌러도 같은 동작이다.
 *
 * 끌 수 없는 켜짐(참가자에게 보이는 보기 전용 등)은 ✕ 없이 상태만 보여 주고, 흐리게 만들지 않는다 —
 * 비활성 버튼이 아니라 상태 표시로 읽혀야 한다.
 */
function ModeButton({
  active,
  dismissible,
  disabled,
  icon,
  label,
  activeClassName,
  dotClassName,
  onClick,
}: {
  active: boolean;
  dismissible: boolean;
  disabled: boolean;
  icon: ReactNode;
  label: string;
  /** 켜졌을 때의 테두리 색 */
  activeClassName: string;
  /** 켜졌을 때의 상태 점 색 */
  dotClassName: string;
  onClick: () => void;
}) {
  const showDismiss = active && dismissible;

  return (
    <Button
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
        active && !dismissible && 'disabled:opacity-100',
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
 * 둘은 동시에 켤 수 없다. 놓아보기 중에는 보기 전용을, 보기 전용 중에는 놓아보기를 막는다.
 * 화면의 비활성화는 안내일 뿐이고, 동시에 누르는 경합은 DB 제약(`rooms_mode_exclusive`)이 막는다.
 * 놓아보기를 끝내면 들어가기 전의 보기 전용 상태로 그대로 돌아온다.
 */
export function BoardModeTools({ members }: { members: RoomMemberWithProfile[] }) {
  const { roomId, room, isOwner, canPlay, patchRoom, syncRoom } = useRoomState();
  const { isActive, startedBy, enter, exit, isPending: isVariationPending } = useVariation();
  const [isViewOnlyPending, startTransition] = useTransition();

  const viewOnly = !room.editMode;
  const starter = members.find((member) => member.userId === startedBy);

  const toggleViewOnly = () => {
    const nextEditMode = viewOnly;

    patchRoom({ editMode: nextEditMode }); // 낙관적 — 방장 본인 화면부터 바꾼다

    startTransition(async () => {
      const result = await setRoomEditMode(roomId, nextEditMode);

      if (result.ok) return;

      await syncRoom();

      // 그사이 누가 놓아보기를 시작했다 — DB 제약이 막았다
      if (isModeConflict(result.error)) toast.error('놓아보기 중이라 보기 전용을 켤 수 없습니다.');
      else toast.error('보기 전용을 바꾸지 못했습니다.');
    });
  };

  // 끝내기는 보기 전용과 무관하게 항상 열어 둔다 — 갇히면 안 된다
  const viewOnlyDisabled = !isOwner || !canPlay || isActive || isViewOnlyPending;
  const variationDisabled = !canPlay || isVariationPending || (!isActive && viewOnly);

  const caption = modeCaption({ isActive, canPlay, viewOnly, isOwner, starterName: starter?.nickname });

  return (
    <div className='flex flex-col gap-3 border-b border-border p-4'>
      <div className='text-xs tracking-tight text-muted-foreground uppercase'>판 모드</div>

      <div className='grid grid-cols-2 gap-2'>
        <ModeButton
          active={viewOnly}
          // 보기 전용은 방장만 끌 수 있다. 참가자에게는 ✕ 없이 상태만 보인다
          dismissible={isOwner && canPlay}
          disabled={viewOnlyDisabled}
          icon={<Eye className='size-4' />}
          label='보기 전용'
          activeClassName='ring-zinc-500'
          dotClassName='bg-zinc-400'
          onClick={toggleViewOnly}
        />

        <ModeButton
          active={isActive}
          dismissible={canPlay}
          disabled={variationDisabled}
          icon={<GitBranch className='size-4' />}
          label='놓아보기'
          activeClassName='ring-red-500/70'
          dotClassName='bg-red-500'
          onClick={isActive ? exit : () => enter()}
        />
      </div>

      <p className='text-xs text-muted-foreground'>{caption}</p>
    </div>
  );
}
