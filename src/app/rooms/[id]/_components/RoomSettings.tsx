'use client';

import { useState, useTransition } from 'react';
import { Check, Copy, Crown, Link2, Lock, LockOpen, UserMinus } from 'lucide-react';
import { toast } from 'sonner';

import { MyNameField } from '@/app/rooms/[id]/_components/MyNameField';
import { RoomExit } from '@/app/rooms/[id]/_components/RoomExit';
import { kickMember, setRoomLocked, transferOwnership } from '@/features/rooms/api/actions';
import { MAX_ROOM_MEMBERS, type RoomMemberWithProfile } from '@/features/rooms/types';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';

type RoomSettingsProps = {
  roomId: string;
  locked: boolean;
  members: RoomMemberWithProfile[];
  inviteToken: string | null;
  meId: string;
  isOwner: boolean;
};

/** 확인창을 거치는 위험한 참가자 관리 동작 */
type MemberAction = { type: 'transfer' | 'kick'; member: RoomMemberWithProfile };

/** 서버 액션을 돌리고, 실패(결과 not ok · 예외)하면 토스트로 알린다 */
const runAction = async (action: () => Promise<{ ok: boolean }>, failMessage: string) => {
  try {
    const result = await action();

    if (!result.ok) toast.error(failMessage);
  } catch {
    toast.error(failMessage);
  }
};

export function RoomSettings({ roomId, locked, members, inviteToken, meId, isOwner }: RoomSettingsProps) {
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const [memberAction, setMemberAction] = useState<MemberAction | null>(null);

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
  };

  // 방장 위임 · 추방은 되돌릴 수 없으므로(위임은 상대가 돌려줘야 하고, 추방은 재입장 요청이 필요하다) 확인창을 거친다
  const confirmMemberAction = () => {
    if (!memberAction) return;

    const { type, member } = memberAction;

    startTransition(async () => {
      if (type === 'transfer') {
        await runAction(() => transferOwnership(roomId, member.userId), '방장을 넘기지 못했습니다.');
      } else {
        await runAction(() => kickMember(roomId, member.userId), '참가자를 내보내지 못했습니다.');
      }

      setMemberAction(null);
    });
  };

  return (
    <div className='flex flex-col gap-4 border-b border-border p-4'>
      <div className='flex items-center justify-between'>
        <span className='text-xs tracking-tight text-muted-foreground uppercase'>방 설정</span>
        {isOwner && (
          <span className='flex h-6 items-center gap-1 rounded bg-amber-500 px-2'>
            <Crown className='size-3 text-white' />
            <span className='text-xs font-medium text-white'>방장</span>
          </span>
        )}
      </div>

      {/* 내 표시 이름 — 게스트는 '게스트 N' 을 자동으로 받으므로 바꿀 자리가 필요하다 */}
      {me && <MyNameField roomId={roomId} nickname={me.nickname} color={me.color} />}

      {/* 초대 링크 — 방장 전용. 무기한이며 재발급하지 않는다. */}
      {isOwner && (
        <div className='flex flex-col gap-2'>
          <div className='flex items-center gap-2 text-xs text-muted-foreground'>
            <Link2 className='size-3.5' />
            초대 링크
            <span className={isFull ? 'text-rose-400' : ''}>
              ({members.length}/{MAX_ROOM_MEMBERS})
            </span>
          </div>

          <Button variant='outline' size='sm' onClick={handleCopy} disabled={!inviteUrl} className='w-full gap-1.5'>
            {copied ? <Check className='size-3.5 text-emerald-500' /> : <Copy className='size-3.5' />}
            {copied ? '복사됨' : '링크 복사'}
          </Button>

          <p className='text-xs text-muted-foreground'>
            링크를 받은 사람은 입장 요청을 보내고, 방장이 승인해야 들어옵니다.
          </p>

          {isFull && <p className='text-xs text-rose-400'>정원이 찼습니다. 더 승인할 수 없습니다.</p>}
        </div>
      )}

      {/* 제어권 잠금 — 방장만 */}
      {isOwner && (
        <Button
          variant='outline'
          size='sm'
          className='w-full gap-1.5'
          disabled={pending}
          onClick={() =>
            startTransition(() => runAction(() => setRoomLocked(roomId, !locked), '제어권 잠금을 바꾸지 못했습니다.'))
          }
        >
          {locked ? <Lock className='size-3.5 text-amber-500' /> : <LockOpen className='size-3.5' />}
          {locked ? '제어권 잠금 해제' : '제어권 잠금'}
        </Button>
      )}

      {/* 참가자 관리 — 방장만 */}
      {isOwner && members.length > 1 && (
        <div className='flex flex-col gap-2'>
          <span className='text-xs text-muted-foreground'>참가자 관리</span>
          {members
            .filter((member) => member.userId !== meId)
            .map((member) => (
              <div key={member.userId} className='flex items-center justify-between gap-2'>
                <div className='flex min-w-0 items-center gap-2'>
                  <span className='size-2 shrink-0 rounded-full' style={{ backgroundColor: member.color }} />
                  <span className='truncate text-sm'>{member.nickname}</span>
                </div>
                <div className='flex shrink-0 gap-1'>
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
              </div>
            ))}
        </div>
      )}

      <RoomExit roomId={roomId} members={members} meId={meId} isOwner={isOwner} />

      <Dialog open={memberAction !== null} onOpenChange={(open) => !open && !pending && setMemberAction(null)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>
              {memberAction?.type === 'transfer'
                ? `${memberAction.member.nickname}님에게 방장을 넘길까요?`
                : `${memberAction?.member.nickname}님을 내보낼까요?`}
            </DialogTitle>
            <DialogDescription>
              {memberAction?.type === 'transfer'
                ? '방장 권한(초대 · 참가자 관리 · 잠금 · 방 삭제)이 넘어가며, 상대가 다시 넘겨주기 전에는 되찾을 수 없습니다.'
                : '내보낸 참가자는 초대 링크로 입장을 다시 요청하고 승인받아야 돌아올 수 있습니다.'}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button variant='outline' disabled={pending} onClick={() => setMemberAction(null)}>
              취소
            </Button>
            <Button
              className='bg-rose-500 text-white hover:bg-rose-600'
              disabled={pending}
              onClick={confirmMemberAction}
            >
              {memberAction?.type === 'transfer' ? '넘기기' : '내보내기'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
