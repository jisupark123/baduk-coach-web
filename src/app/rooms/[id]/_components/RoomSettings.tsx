'use client';

import { useState, useTransition } from 'react';
import { Check, Copy, Crown, Lock, LockOpen, Settings, UserMinus } from 'lucide-react';
import { toast } from 'sonner';

import { MemberActionDialog, type MemberAction } from '@/app/rooms/[id]/_components/MemberActionDialog';
import { MemberIcon } from '@/app/rooms/[id]/_components/MemberIcon';
import { MyNameField } from '@/app/rooms/[id]/_components/MyNameField';
import { RoomExit } from '@/app/rooms/[id]/_components/RoomExit';
import { RoomSettingsDialog } from '@/app/rooms/[id]/_components/RoomSettingsDialog';
import { setRoomLocked } from '@/features/rooms/api/actions';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { MAX_ROOM_MEMBERS, type RoomMemberWithProfile } from '@/features/rooms/types';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/css';

type RoomSettingsProps = {
  members: RoomMemberWithProfile[];
  inviteToken: string | null;
};

/** 서버 액션을 돌리고, 실패(결과 not ok · 예외)하면 토스트로 알린다 */
const runAction = async (action: () => Promise<{ ok: boolean }>, failMessage: string) => {
  try {
    const result = await action();

    if (!result.ok) toast.error(failMessage);
  } catch {
    toast.error(failMessage);
  }
};

/**
 * 사이드바 아래 방 설정 · 참가자 관리.
 *
 * 방 · 나 · 잠금 · 방장 여부는 `useRoomState` 에서 읽는다 — 방장이 잠그거나 위임하면 새로고침 없이 바로 반영되어야 한다.
 */
export function RoomSettings({ members, inviteToken }: RoomSettingsProps) {
  const { roomId, room, meId, isOwner } = useRoomState();
  const { locked } = room;
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const [memberAction, setMemberAction] = useState<MemberAction | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);

  // 초대 링크는 방장만 조회할 수 있다 (RLS). 비방장에게는 inviteToken 이 null 로 온다.
  const inviteUrl = inviteToken
    ? `${typeof window === 'undefined' ? '' : window.location.origin}/invite/${inviteToken}`
    : null;
  const isFull = members.length >= MAX_ROOM_MEMBERS;
  const me = members.find((member) => member.userId === meId);

  const handleCopy = async () => {
    if (!inviteUrl) return;

    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);

    // 복사는 그대로 하되, 정원이 찼으면 링크를 받은 사람이 들어올 수 없다는 것만 알린다
    if (isFull) toast.warning(`정원(${MAX_ROOM_MEMBERS}명)이 찼습니다. 지금은 입장 요청을 승인할 수 없습니다.`);
  };

  return (
    <div className='flex flex-col gap-4 border-t border-border p-4'>
      <div className='flex items-center justify-between'>
        <div className='flex items-center gap-2'>
          <span className='text-xs tracking-tight text-muted-foreground uppercase'>방 설정</span>
          {isOwner && (
            <span className='flex h-5 items-center gap-1 rounded bg-amber-500 px-1.5'>
              <Crown className='size-3 text-white' />
              <span className='text-xs font-medium text-white'>방장</span>
            </span>
          )}
        </div>
        <Button
          variant='ghost'
          size='icon'
          className='size-7 text-muted-foreground hover:text-foreground'
          title='설정'
          aria-label='설정'
          onClick={() => setSettingsOpen(true)}
        >
          <Settings className='size-4' />
        </Button>
      </div>

      {/* 초대 링크 — 방장 전용. 무기한이며 재발급하지 않는다. */}
      {isOwner && (
        <Button
          variant='outline'
          size='sm'
          title='링크를 받은 사람은 입장을 요청하고, 방장이 승인하면 들어옵니다.'
          onClick={handleCopy}
          disabled={!inviteUrl}
          className='w-full gap-1.5'
        >
          {copied ? <Check className='size-3.5 text-emerald-500' /> : <Copy className='size-3.5' />}
          {copied ? '복사됨' : '초대 링크 복사'}
        </Button>
      )}

      {/* 제어권 잠금 — 방장만 */}
      {isOwner && (
        <Button
          variant='outline'
          size='sm'
          // 잠겨 있는 동안은 버튼을 하늘색으로 채워 상태가 한눈에 보이게 한다
          className={cn(
            'w-full gap-1.5',
            locked &&
              'border-sky-500 bg-sky-500 text-white hover:bg-sky-600 hover:text-white dark:border-sky-500 dark:bg-sky-500 dark:hover:bg-sky-600',
          )}
          title={
            locked
              ? '잠금을 풀면 모든 참가자가 다시 판을 조작할 수 있습니다.'
              : '잠그면 방장만 판을 조작할 수 있습니다.'
          }
          disabled={pending}
          onClick={() =>
            startTransition(() => runAction(() => setRoomLocked(roomId, !locked), '제어권 잠금을 바꾸지 못했습니다.'))
          }
        >
          {locked ? <Lock className='size-3.5 text-white' /> : <LockOpen className='size-3.5' />}
          {locked ? '제어권 잠금 해제' : '제어권 잠금'}
        </Button>
      )}

      {/* 참가자 — 첫 행은 내 이름(게스트는 '게스트 N' 을 자동으로 받으므로 바꿀 자리가 필요하다).
          방장에게는 다른 참가자 행에 위임 · 추방 버튼이 붙는다 */}
      <div className='flex flex-col gap-2'>
        <span className='text-xs text-muted-foreground'>{isOwner ? '참가자 관리' : '참가자'}</span>

        {me && <MyNameField roomId={roomId} nickname={me.nickname} color={me.color} />}

        {members
          .filter((member) => member.userId !== meId)
          .map((member) => (
            <div key={member.userId} className='flex items-center justify-between gap-2'>
              <div className='flex min-w-0 items-center gap-2'>
                <MemberIcon color={member.color} size='sm' />
                <span className='truncate text-sm'>{member.nickname}</span>
              </div>
              {isOwner && (
                <div className='flex shrink-0 gap-1'>
                  {/* 툴팁은 브라우저 기본(title)으로 통일한다 — '이름 바꾸기' 등 다른 아이콘 버튼과 같다 */}
                  <Button
                    variant='ghost'
                    size='icon'
                    className='size-7'
                    title='방장 위임'
                    disabled={pending}
                    onClick={() => setMemberAction({ type: 'transfer', member })}
                  >
                    <Crown className='size-3.5' />
                  </Button>
                  <Button
                    variant='ghost'
                    size='icon'
                    className='size-7 text-rose-400'
                    title='추방'
                    disabled={pending}
                    onClick={() => setMemberAction({ type: 'kick', member })}
                  >
                    <UserMinus className='size-3.5' />
                  </Button>
                </div>
              )}
            </div>
          ))}
      </div>

      {/* 자주 쓰지 않는 동작은 설정 모달에 모은다. 초대 링크 복사 · 제어권 잠금만 사이드바에 남긴다 */}
      <RoomSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} onExit={() => setExitOpen(true)} />

      <RoomExit open={exitOpen} onOpenChange={setExitOpen} members={members} />

      <MemberActionDialog action={memberAction} onClose={() => setMemberAction(null)} />
    </div>
  );
}
