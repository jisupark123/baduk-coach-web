import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { getMyProfile } from '@/features/auth/api/profile';
import { AuthStatus } from '@/features/auth/components/AuthStatus';
import { CreateRoomDialog } from '@/features/rooms/components/CreateRoomDialog';
import { Alert, AlertDescription } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';

type HomeProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function Home({ searchParams }: HomeProps) {
  const { error } = await searchParams;
  const profile = await getMyProfile();

  // 게스트는 초대받은 방에만 들어간다. 방을 만들려면 로그인해야 한다 (create_room RPC 가 거부).
  const canCreateRoom = Boolean(profile) && !profile?.is_guest;

  return (
    <div className='flex min-h-screen flex-col items-center justify-center bg-background bg-[radial-gradient(ellipse_at_top,var(--tw-gradient-stops))] from-primary/20 via-background to-background text-foreground'>
      <header className='absolute inset-x-0 top-0 flex items-center justify-end px-4 py-3'>
        <AuthStatus />
      </header>

      <main className='mx-auto mt-[-10vh] flex w-full max-w-4xl flex-col items-center px-4 text-center'>
        <div className='mb-8 inline-flex items-center rounded-full border border-border bg-muted/50 px-3 py-1 text-sm text-muted-foreground backdrop-blur-md'>
          <span className='flex items-center gap-2'>
            <span className='relative flex h-2 w-2'>
              <span className='absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75' />
              <span className='relative inline-flex h-2 w-2 rounded-full bg-primary' />
            </span>
            새로운 바둑 복기 시스템 베타 오픈
          </span>
        </div>

        <h1 className='mb-8 bg-linear-to-br from-foreground to-muted-foreground bg-clip-text text-5xl font-bold tracking-tight text-transparent sm:text-7xl'>
          바둑 실력 향상의 <br className='hidden sm:block' /> 새로운 패러다임
        </h1>

        <p className='mb-12 max-w-2xl leading-normal text-muted-foreground sm:text-xl sm:leading-8'>
          실시간 커서 동기화와 참고도 공유 기능을 통해 생생하게 바둑을 복기하세요. 음성과 채팅으로 실시간 소통하며 더
          깊이 있는 바둑의 세계를 경험할 수 있습니다.
        </p>

        {error && (
          <Alert variant='destructive' className='mb-8 max-w-sm text-left'>
            <AlertDescription>
              {error === 'guest'
                ? '게스트는 복기실을 만들 수 없습니다. 로그인 후 다시 시도해 주세요.'
                : '복기실을 만들지 못했습니다. 다시 시도해 주세요.'}
            </AlertDescription>
          </Alert>
        )}

        <div className='flex flex-col gap-4 sm:flex-row'>
          {canCreateRoom ? (
            <CreateRoomDialog />
          ) : (
            <Button
              asChild
              size='lg'
              className='h-12 border-0 px-8 text-base shadow-none transition-all hover:shadow-lg'
            >
              <Link href='/login?next=/'>
                복기 도구 시작하기 <ArrowRight className='ml-2 h-4 w-4' />
              </Link>
            </Button>
          )}
          <Button
            asChild
            variant='outline'
            size='lg'
            className='h-12 border-border bg-background/50 px-8 text-base backdrop-blur-md transition-colors hover:bg-accent hover:text-accent-foreground'
          >
            <Link href='/about'>자세히 알아보기</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
