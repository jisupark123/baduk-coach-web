'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

import { InviteGate } from '@/app/invite/_components/InviteGate';
import { JoinWaiting } from '@/app/invite/_components/JoinWaiting';
import { TrackOnMount } from '@/features/analytics/components/TrackOnMount';
import { requestJoin } from '@/features/rooms/api/join-actions';
import { joinRequestErrorMessage, joinRequestFailReason } from '@/features/rooms/api/join-errors';
import { StatusScreen } from '@/shared/components/StatusScreen';
import { Button } from '@/shared/components/ui/button';
import { throwWithoutData } from '@/shared/lib/query-client';
import { getCurrentUser } from '@/shared/lib/supabase/user';
import { roomPath } from '@/shared/utils/paths';

type InviteEntry =
  | { status: 'signed_out' }
  | { status: 'joined'; roomId: string }
  | { status: 'pending'; roomId: string }
  | { status: 'failed'; error: string };

/**
 * 참여 방식 선택(게스트 · 소셜) → 입장 요청 → **방장 승인** → 멤버 등록(editor) → 방으로 이동.
 * 이미 멤버라면 승인 없이 곧바로 들어간다.
 *
 * 게스트도 회원과 똑같이 승인을 거친다. 다른 점은 계정을 만드는 방식뿐이다.
 */
export function InviteScreen() {
  const router = useRouter();
  const token = useSearchParams().get('token') ?? '';

  // 로그인한 사람은 링크를 연 것만으로 입장을 요청한다. 화면이 떠 있는 동안 요청이 되풀이되지 않게 한 번만 부른다
  const { data: result } = useQuery({
    queryKey: ['invite', token],
    queryFn: async (): Promise<InviteEntry> => {
      // 비로그인 — 게스트로 참여할지 로그인할지 먼저 고르게 한다.
      // 여기서 바로 익명 계정을 만들면 링크 미리보기·봇 방문만으로도 계정이 쌓인다.
      if (!(await getCurrentUser())) return { status: 'signed_out' };

      const joined = await requestJoin(token);

      return joined.ok ? { status: joined.status, roomId: joined.room_id } : { status: 'failed', error: joined.error };
    },
    staleTime: Infinity,
    gcTime: 0,
    throwOnError: throwWithoutData,
  });

  const joinedRoomId = result?.status === 'joined' ? result.roomId : null;

  useEffect(() => {
    if (joinedRoomId) router.replace(roomPath(joinedRoomId));
  }, [joinedRoomId, router]);

  if (!result || result.status === 'joined') return <div className='min-h-svh bg-background' />;
  if (result.status === 'signed_out') return <InviteGate token={token} />;
  if (result.status === 'pending') return <JoinWaiting roomId={result.roomId} />;

  return (
    <>
      <TrackOnMount event={{ kind: 'room_join_failed', props: { reason: joinRequestFailReason(result.error) } }} />
      <StatusScreen
        theme='dark'
        icon={<XCircle className='size-9 text-rose-400' />}
        title='복기실에 들어갈 수 없어요'
        description={joinRequestErrorMessage(result.error)}
        actions={
          <Button asChild variant='outline'>
            <Link href='/'>홈으로</Link>
          </Button>
        }
      />
    </>
  );
}
