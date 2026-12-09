'use client';

import { useState, useTransition } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { toast } from 'sonner';

import { MemberIcon } from '@/app/rooms/[id]/_components/MemberIcon';
import { updateNickname } from '@/features/auth/api/profile-actions';
import { NICKNAME_MAX_LENGTH } from '@/features/auth/constants';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

type MyNameFieldProps = {
  roomId: string;
  nickname: string;
  color: string;
};

/**
 * 참가자 목록 첫 행 — 내 이름과 이름 바꾸기.
 * 다른 참가자 행과 같은 모양(색 점 + 이름)이라 목록 안에서 자연스럽게 읽힌다.
 * 게스트는 '게스트 N' 을 자동으로 받으므로 스스로 이름을 붙일 수단이 있어야 한다.
 * 회원도 같은 자리를 쓴다 — 게스트 전용 UI 를 따로 두면 화면이 갈라진다.
 */
export function MyNameField({ roomId, nickname, color }: MyNameFieldProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(nickname);
  const [pending, startTransition] = useTransition();

  const save = () => {
    const trimmed = draft.trim();

    if (!trimmed || trimmed === nickname) {
      setEditing(false);
      setDraft(nickname);

      return;
    }

    startTransition(async () => {
      try {
        const result = await updateNickname(trimmed, roomId);

        if (!result.ok) {
          // 입력을 남겨 두고 편집 상태를 유지한다 — 다시 시도할 수 있어야 한다
          toast.error('이름을 바꾸지 못했습니다.');

          return;
        }
      } catch {
        toast.error('이름을 바꾸지 못했습니다.');

        return;
      }

      setEditing(false);
    });
  };

  const cancel = () => {
    setDraft(nickname);
    setEditing(false);
  };

  return (
    <>
      {editing ? (
        <div className='flex items-center gap-1'>
          <Input
            autoFocus
            value={draft}
            maxLength={NICKNAME_MAX_LENGTH}
            disabled={pending}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') save();
              if (event.key === 'Escape') cancel();
            }}
            className='h-8 flex-1 text-sm'
          />
          <Button variant='ghost' size='icon' className='size-8' title='저장' disabled={pending} onClick={save}>
            <Check className='size-3.5 text-emerald-500' />
          </Button>
          <Button variant='ghost' size='icon' className='size-8' title='취소' disabled={pending} onClick={cancel}>
            <X className='size-3.5' />
          </Button>
        </div>
      ) : (
        <div className='flex items-center gap-2'>
          {/* 커서·아바타와 같은 색 — 반상에서 움직이는 게 나라는 걸 여기서 연결해 준다 */}
          <MemberIcon color={color} size='sm' />
          <span className='min-w-0 truncate text-sm'>{nickname}</span>
          <span className='shrink-0 text-xs text-muted-foreground'>(나)</span>
          <span className='flex-1' />
          <Button
            variant='ghost'
            size='icon'
            className='size-7'
            title='이름 바꾸기'
            onClick={() => {
              setDraft(nickname);
              setEditing(true);
            }}
          >
            <Pencil className='size-3.5' />
          </Button>
        </div>
      )}
    </>
  );
}
