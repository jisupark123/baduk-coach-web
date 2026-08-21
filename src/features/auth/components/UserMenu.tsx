'use client';

import type { Profile } from '@/features/auth/api/profile';
import { signOut } from '@/features/auth/api/sign-out';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';

export function UserMenu({ profile }: { profile: Profile }) {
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
      <PopoverContent align='end' className='w-56'>
        <div className='flex flex-col gap-3'>
          <div className='flex items-center gap-3'>
            <Avatar size='lg'>
              {profile.avatar_url && <AvatarImage src={profile.avatar_url} alt={profile.nickname} />}
              <AvatarFallback>{initial}</AvatarFallback>
            </Avatar>
            <span className='truncate text-sm font-semibold'>{profile.nickname}</span>
          </div>
          <form action={signOut}>
            <Button type='submit' variant='outline' size='sm' className='w-full'>
              로그아웃
            </Button>
          </form>
        </div>
      </PopoverContent>
    </Popover>
  );
}
