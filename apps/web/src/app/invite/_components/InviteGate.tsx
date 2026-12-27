'use client';

import { useState } from 'react';
import { UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { JoinWaiting } from '@/app/invite/_components/JoinWaiting';
import { track } from '@/features/analytics/track';
import { signInAsGuest } from '@/features/auth/api/sign-in';
import { GoogleLoginButton } from '@/features/auth/components/GoogleLoginButton';
import { requestJoin } from '@/features/rooms/api/join-actions';
import { joinRequestErrorMessage, joinRequestFailReason } from '@/features/rooms/api/join-errors';
import { Alert, AlertDescription } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';
import { Separator } from '@/shared/components/ui/separator';
import { invitePath, roomPath } from '@/shared/utils/paths';

/**
 * 비로그인 상태로 초대 링크를 열었을 때 보이는 선택 화면.
 *
 * 링크를 여는 것만으로 익명 계정을 만들지 않는다 — 미리보기 봇이나 단순 방문으로도
 * `auth.users` 행과 입장 요청이 쌓이기 때문이다. 사용자가 게스트를 고를 때만 발급한다.
 */
export function InviteGate({ token }: { token: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waitingRoomId, setWaitingRoomId] = useState<string | null>(null);

  const handleGuest = async () => {
    setLoading(true);
    setError(null);
    track({ kind: 'guest_join_clicked', props: {} });

    const session = await signInAsGuest();

    if (!session.ok) {
      const isDisabled = session.code === 'anonymous_provider_disabled';

      track({ kind: 'room_join_failed', props: { reason: isDisabled ? 'guest_disabled' : 'guest_failed' } });
      setError(
        isDisabled
          ? '지금은 게스트로 참여할 수 없습니다. 로그인으로 참여해 주세요.'
          : '게스트로 참여하지 못했습니다. 잠시 후 다시 시도해 주세요.',
      );
      setLoading(false);

      return;
    }

    const result = await requestJoin(token);

    if (!result.ok) {
      track({ kind: 'room_join_failed', props: { reason: joinRequestFailReason(result.error) } });
      setError(joinRequestErrorMessage(result.error));
      setLoading(false);

      return;
    }

    // 새로 만든 게스트가 이미 멤버일 리는 없지만, RPC 계약을 그대로 따른다
    if (result.status === 'joined') {
      router.replace(roomPath(result.room_id));

      return;
    }

    // 초대를 다시 읽으면 requestJoin 이 한 번 더 나간다. 여기서 바로 대기 화면으로 넘긴다.
    setWaitingRoomId(result.room_id);
  };

  if (waitingRoomId) return <JoinWaiting roomId={waitingRoomId} />;

  return (
    <div className='flex min-h-svh flex-col items-center justify-center gap-8 bg-background px-4 text-foreground'>
      <div className='flex w-full max-w-sm flex-col gap-8'>
        <div className='flex flex-col gap-2 text-center'>
          <h1 className='text-2xl font-bold tracking-tight'>복기실에 초대받았습니다</h1>
          <p className='text-sm text-muted-foreground'>참여 방식을 고르면 방장에게 입장 요청이 전달됩니다.</p>
        </div>

        {error && (
          <Alert variant='destructive'>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className='flex flex-col gap-3'>
          <Button
            data-testid='join-as-guest'
            size='lg'
            disabled={loading}
            onClick={handleGuest}
            className='h-12 w-full gap-3 text-base'
          >
            <UserRound className='size-5' />
            {loading ? '참여하는 중…' : '게스트로 참여하기'}
          </Button>

          <div className='flex items-center gap-3'>
            <Separator className='flex-1' />
            <span className='text-xs text-muted-foreground'>또는</span>
            <Separator className='flex-1' />
          </div>

          <GoogleLoginButton next={invitePath(token)} />
        </div>

        <p className='text-center text-xs text-muted-foreground'>
          게스트는 이 방에만 참여할 수 있고, 브라우저를 바꾸면 다시 요청해야 합니다.
        </p>
      </div>
    </div>
  );
}
