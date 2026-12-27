'use client';

import { useState } from 'react';
import Link from 'next/link';

import type { Profile } from '@/features/auth/api/account';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';

export function UserMenu({ profile }: { profile: Profile }) {
  const [isPending, setPending] = useState(false);

  const handleSignOut = async () => {
    setPending(true);

    // 홈의 첫 화면에 Supabase 클라이언트가 실리지 않게 누를 때 불러온다
    const { signOut } = await import('@/features/auth/api/sign-out');

    await signOut();
  };

  const initial = profile.nickname.trim().charAt(0) || '기';

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type='button' className='flex cursor-pointer items-center gap-2 rounded-full p-1 hover:bg-accent'>
          <Avatar>
            {profile.avatar_url && <AvatarImage src={profile.avatar_url} alt={profile.nickname} />}
            <AvatarFallback>{initial}</AvatarFallback>
          </Avatar>
          <span className='hidden max-w-32 truncate text-sm text-foreground sm:block'>{profile.nickname}</span>
        </button>
      </PopoverTrigger>
      {/* 팝오버는 body 아래에 그려져 홈의 라이트 범위를 벗어난다 — 여기서 다시 라이트로 되돌린다 (globals.css) */}
      <PopoverContent data-theme='light' align='end' className='w-56 font-sans-kr'>
        <div className='flex flex-col gap-3'>
          <div className='flex items-center gap-3'>
            <Avatar size='lg'>
              {profile.avatar_url && <AvatarImage src={profile.avatar_url} alt={profile.nickname} />}
              <AvatarFallback>{initial}</AvatarFallback>
            </Avatar>
            <div className='flex min-w-0 flex-col'>
              <span className='truncate text-sm font-semibold'>{profile.nickname}</span>
              {profile.is_guest && <span className='text-xs text-muted-foreground'>게스트</span>}
            </div>
          </div>

          {/* 게스트는 방을 만들 수 없다. 정식 계정으로 올라설 길을 여기서 열어 준다. */}
          {profile.is_guest && (
            <Button asChild size='sm' className='w-full'>
              <Link href='/login'>로그인하기</Link>
            </Button>
          )}

          <Button
            variant='outline'
            size='sm'
            className='w-full'
            disabled={isPending}
            onClick={() => void handleSignOut().catch(() => setPending(false))}
          >
            {profile.is_guest ? '나가기' : '로그아웃'}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
