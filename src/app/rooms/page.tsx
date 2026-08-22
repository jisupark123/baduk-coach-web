import { Crown, Plus, Users } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { AuthStatus } from '@/features/auth/components/AuthStatus';
import { createRoom } from '@/features/rooms/api/actions';
import { getMyRooms } from '@/features/rooms/api/queries';
import { Alert, AlertDescription } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';
import { createClient } from '@/shared/lib/supabase/server';

type RoomsPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function RoomsPage({ searchParams }: RoomsPageProps) {
  const { error } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/rooms');

  const rooms = await getMyRooms();

  return (
    <div className='flex h-svh flex-col overflow-y-auto bg-background text-foreground'>
      <header className='flex items-center justify-between border-b border-border px-6 py-4'>
        <h1 className='text-lg font-semibold tracking-tight'>내 복기실</h1>
        <AuthStatus />
      </header>

      <main className='mx-auto w-full max-w-3xl flex-1 px-6 py-8'>
        {error && (
          <Alert variant='destructive' className='mb-6'>
            <AlertDescription>방을 만들지 못했습니다. 다시 시도해 주세요.</AlertDescription>
          </Alert>
        )}

        {/* 방 생성 — 소스 선택 없이 바로 만들고, 기보는 방 안에서 올린다 */}
        <form action={createRoom} className='mb-8 flex flex-col gap-3 rounded-xl border border-border bg-card p-4'>
          <label htmlFor='title' className='text-xs tracking-tight text-muted-foreground uppercase'>
            새 복기실
          </label>
          <div className='flex flex-col gap-2 sm:flex-row'>
            <input
              id='title'
              name='title'
              maxLength={40}
              placeholder='복기실 이름 (비워두면 “새 복기실”)'
              className='h-10 flex-1 rounded-lg border border-border bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-sky-500'
            />
            <select
              name='boardSize'
              defaultValue='19'
              className='h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus-visible:border-sky-500'
            >
              <option value='19'>19로</option>
              <option value='13'>13로</option>
              <option value='9'>9로</option>
            </select>
            <Button type='submit' className='h-10 gap-2'>
              <Plus className='size-4' />
              만들기
            </Button>
          </div>
        </form>

        {rooms.length === 0 ? (
          <p className='py-16 text-center text-sm text-muted-foreground'>
            아직 복기실이 없습니다. 위에서 하나 만들어 보세요.
          </p>
        ) : (
          <ul className='flex flex-col gap-2'>
            {rooms.map((room) => (
              <li key={room.id}>
                <Link
                  href={`/rooms/${room.id}`}
                  className='flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:bg-accent'
                >
                  <div className='flex min-w-0 flex-col gap-1'>
                    <div className='flex items-center gap-2'>
                      <span className='truncate text-sm font-medium'>{room.title}</span>
                      {room.isOwner && <Crown className='size-3.5 shrink-0 text-amber-500' />}
                    </div>
                    <span className='text-xs text-muted-foreground'>{room.boardSize}로</span>
                  </div>
                  <div className='flex shrink-0 items-center gap-1 text-xs text-muted-foreground'>
                    <Users className='size-3.5' />
                    {room.memberCount}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
