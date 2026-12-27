import { Suspense } from 'react';
import type { Metadata } from 'next';

import { LoginScreen } from '@/app/login/_components/LoginScreen';
import { isQaLoginEnabled } from '@/features/auth/qa-login';

export const metadata: Metadata = { title: '로그인 | 다음 한 수', robots: { index: false } };

export default function LoginPage() {
  // QA 로그인 페이지(src/app/auth/qa-login/page.tsx)와 같은 조건 — 페이지가 열려 있을 때만 버튼을 보인다
  const qaLoginEnabled = isQaLoginEnabled({
    QA_LOGIN: process.env.QA_LOGIN,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });

  return (
    <Suspense fallback={<div data-theme='light' className='min-h-svh bg-stone-50' />}>
      <LoginScreen qaLoginEnabled={qaLoginEnabled} />
    </Suspense>
  );
}
