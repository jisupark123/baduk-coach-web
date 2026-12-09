'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { Check, Copy, Crown, Lock, LockOpen, LogOut, Settings, Upload, UserMinus } from 'lucide-react';
import { toast } from 'sonner';

import { MemberIcon } from '@/app/rooms/[id]/_components/MemberIcon';
import { MyNameField } from '@/app/rooms/[id]/_components/MyNameField';
import { RoomExit } from '@/app/rooms/[id]/_components/RoomExit';
import { kickMember, setRoomLocked, transferOwnership } from '@/features/rooms/api/actions';
import { useBoardDisplay } from '@/features/rooms/board/BoardDisplayProvider';
import { MAX_ROOM_MEMBERS, type RoomMemberWithProfile } from '@/features/rooms/types';
import { useSgfUpload } from '@/features/rooms/upload/SgfUploadProvider';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Separator } from '@/shared/components/ui/separator';
import { Switch } from '@/shared/components/ui/switch';
import { cn } from '@/shared/utils/css';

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

/** 표시 설정 한 줄 — 이름을 눌러도 스위치가 바뀐다 */
/** 설정 모달의 한 묶음 — 제목(있으면) 아래에 항목을 쌓는다 */
function SettingsSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className='flex flex-col gap-4'>
      {title && <h3 className='text-xs text-muted-foreground'>{title}</h3>}
      {children}
    </section>
  );
}

/** 표시 설정 한 줄 — 보조글이 있으면 이름 아래에 두고, 이름을 눌러도 스위치가 바뀐다 */
function DisplaySwitch({
  id,
  label,
  description,
  checked,
  onCheckedChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className='flex items-center justify-between gap-4'>
      <label htmlFor={id} className='flex cursor-pointer flex-col gap-0.5'>
        <span className='text-sm'>{label}</span>
        {description && <span className='text-xs text-muted-foreground'>{description}</span>}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

export function RoomSettings({ roomId, locked, members, inviteToken, meId, isOwner }: RoomSettingsProps) {
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const [memberAction, setMemberAction] = useState<MemberAction | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const { canUpload, isBusy: isUploading, pickFile } = useSgfUpload();
  const display = useBoardDisplay();

  // 초대 링크는 방장만 조회할 수 있다 (RLS). 비방장에게는 inviteToken 이 null 로 온다.
  const inviteUrl = inviteToken
    ? `${typeof window === 'undefined' ? '' : window.location.origin}/invite/${inviteToken}`
    : null;
  const isFull = members.length >= MAX_ROOM_MEMBERS;
  const uploadDescription = !canUpload
    ? '지금은 기보를 올릴 수 없습니다.'
    : isOwner
      ? 'SGF 기보를 불러와 이 방의 기보로 설정합니다. 판 위에 파일을 끌어다 놓아도 됩니다.'
      : 'SGF 기보를 올립니다. 방장이 승인하면 이 방의 기보로 설정됩니다.';
  const me = members.find((member) => member.userId === meId);

  const handleCopy = async () => {
    if (!inviteUrl) return;

    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);

    // 복사는 그대로 하되, 정원이 찼으면 링크를 받은 사람이 들어올 수 없다는 것만 알린다
    if (isFull) toast.warning(`정원(${MAX_ROOM_MEMBERS}명)이 찼습니다. 지금은 입장 요청을 승인할 수 없습니다.`);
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
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className='sm:max-w-sm'>
          <DialogHeader>
            <DialogTitle>방 설정</DialogTitle>
          </DialogHeader>

          {/* 원본 · 놓아보기 표시를 따로 켜고 끈다 */}
          <SettingsSection title='원본 기보'>
            <DisplaySwitch
              id='display-main-sequence-numbers'
              label='수순 표시'
              checked={display.mainSequenceNumbers}
              onCheckedChange={display.setMainSequenceNumbers}
            />
          </SettingsSection>

          <Separator />

          <SettingsSection title='놓아보기'>
            <DisplaySwitch
              id='display-variation-sequence-numbers'
              label='수순 표시'
              checked={display.variationSequenceNumbers}
              onCheckedChange={display.setVariationSequenceNumbers}
            />
            <DisplaySwitch
              id='display-actor-colors'
              label='사용자 구분 테두리 표시'
              checked={display.actorColors}
              onCheckedChange={display.setActorColors}
            />
          </SettingsSection>

          <Separator />

          <SettingsSection title='기보'>
            <div className='flex flex-col gap-1.5'>
              <Button
                variant='outline'
                size='sm'
                disabled={!canUpload || isUploading}
                onClick={() => {
                  // 파일 선택 창은 사용자 클릭 안에서 바로 열어야 브라우저가 막지 않는다 — 모달은 그다음 닫는다
                  pickFile();
                  setSettingsOpen(false);
                }}
                className='w-full gap-1.5'
              >
                <Upload className='size-3.5' />
                {isUploading ? '올리는 중…' : 'SGF 업로드'}
              </Button>
              <p className='text-xs text-muted-foreground'>{uploadDescription}</p>
            </div>
          </SettingsSection>

          <Separator />

          <SettingsSection>
            {/* 되돌릴 수 없는 동작이라 빨간색으로 구분한다 */}
            <Button
              variant='outline'
              size='sm'
              className='w-full gap-1.5 text-rose-400 hover:text-rose-400'
              onClick={() => {
                setSettingsOpen(false);
                setExitOpen(true);
              }}
            >
              <LogOut className='size-3.5' />방 나가기
            </Button>
          </SettingsSection>
        </DialogContent>
      </Dialog>

      <RoomExit
        open={exitOpen}
        onOpenChange={setExitOpen}
        roomId={roomId}
        members={members}
        meId={meId}
        isOwner={isOwner}
      />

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
                ? '방장 권한(초대 · 참가자 관리 · 잠금)이 넘어가며, 상대가 다시 넘겨주기 전에는 되찾을 수 없습니다.'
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
