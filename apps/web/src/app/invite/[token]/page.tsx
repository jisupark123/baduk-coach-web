import Link from 'next/link';
import { redirect } from 'next/navigation';

import { InviteGate } from '@/app/invite/[token]/_components/InviteGate';
import { JoinWaiting } from '@/app/invite/[token]/_components/JoinWaiting';
import { TrackOnMount } from '@/features/analytics/components/TrackOnMount';
import { requestJoin } from '@/features/rooms/api/join-actions';
import { joinRequestErrorMessage, joinRequestFailReason } from '@/features/rooms/api/join-errors';
import { Alert, AlertDescription } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';
import { getCurrentUser } from '@/shared/lib/supabase/server';

type InvitePageProps = {
  params: Promise<{ token: string }>;
};

/**
 * 초대 링크 진입점.
 * 참여 방식 선택(게스트 · 소셜) → 입장 요청 → **방장 승인** → 멤버 등록(editor) → 방으로 리다이렉트.
 * 이미 멤버라면 승인 없이 곧바로 들어간다.
 *
 * 게스트도 회원과 똑같이 승인을 거친다. 다른 점은 계정을 만드는 방식뿐이다.
 */
export default async function InvitePage({ params }: InvitePageProps) {
  const { token } = await params;

  const user = await getCurrentUser();

  // 비로그인 — 게스트로 참여할지 로그인할지 먼저 고르게 한다.
  // 여기서 바로 익명 계정을 만들면 링크 미리보기·봇 방문만으로도 계정이 쌓인다.
  if (!user) return <InviteGate token={token} />;

  const result = await requestJoin(token);

  if (result.ok && result.status === 'joined') redirect(`/rooms/${result.room_id}`);

  if (result.ok) return <JoinWaiting roomId={result.room_id} />;

  return (
    <div className='flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-4 text-foreground'>
      <TrackOnMount event={{ kind: 'room_join_failed', props: { reason: joinRequestFailReason(result.error) } }} />
      <Alert variant='destructive' className='max-w-sm'>
        <AlertDescription>{joinRequestErrorMessage(result.error)}</AlertDescription>
      </Alert>

      <Button asChild variant='outline'>
        <Link href='/'>홈으로</Link>
      </Button>
    </div>
  );
}
