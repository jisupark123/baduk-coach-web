'use client';

import Link from 'next/link';

import { UserMenu } from '@/features/auth/components/UserMenu';
import { useMyAccount } from '@/features/auth/useMyAccount';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/css';

/** 로그인 상태면 프로필(관리자는 관리 버튼도), 아니면 로그인 버튼 */
export function AuthStatus() {
  const { data: account, isPending } = useMyAccount();

  if (!account) {
    return (
      // 확인하는 동안에는 자리만 잡아 둔다 — 로그인한 사람에게 로그인 버튼이 잠깐 보이지 않게 한다
      <Button asChild variant='ghost' size='sm' className={cn(isPending && 'invisible')}>
        <Link href='/login'>로그인</Link>
      </Button>
    );
  }

  return (
    <>
      {account.roles.includes('admin') && (
        <Button asChild variant='outline' size='sm'>
          <Link href='/admin'>관리</Link>
        </Button>
      )}
      <UserMenu profile={account.profile} />
    </>
  );
}
