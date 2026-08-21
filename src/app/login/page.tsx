import { redirect } from 'next/navigation';

import { GoogleLoginButton } from '@/features/auth/components/GoogleLoginButton';
import { Alert, AlertDescription } from '@/shared/components/ui/alert';
import { createClient } from '@/shared/lib/supabase/server';

type LoginPageProps = {
  searchParams: Promise<{ next?: string; error?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next, error } = await searchParams;
  const safeNext = next?.startsWith('/') && !next.startsWith('//') ? next : '/';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect(safeNext);

  return (
    <div className='flex min-h-screen flex-col items-center justify-center bg-background px-4 text-foreground'>
      <div className='flex w-full max-w-sm flex-col gap-8'>
        <div className='flex flex-col gap-2 text-center'>
          <h1 className='text-2xl font-bold tracking-tight'>로그인</h1>
          <p className='text-sm text-muted-foreground'>복기실을 만들고 함께 두려면 로그인이 필요합니다.</p>
        </div>

        {error && (
          <Alert variant='destructive'>
            <AlertDescription>로그인에 실패했습니다. 다시 시도해 주세요.</AlertDescription>
          </Alert>
        )}

        <GoogleLoginButton next={safeNext} />
      </div>
    </div>
  );
}
