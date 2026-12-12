import Link from 'next/link';

import { getMyProfile } from '@/features/auth/api/profile';
import { UserMenu } from '@/features/auth/components/UserMenu';
import { Button } from '@/shared/components/ui/button';

/** 로그인 상태면 프로필, 아니면 로그인 버튼 */
export async function AuthStatus() {
  const profile = await getMyProfile();

  if (!profile) {
    return (
      <Button asChild variant='ghost' size='sm'>
        <Link href='/login'>로그인</Link>
      </Button>
    );
  }

  return <UserMenu profile={profile} />;
}
