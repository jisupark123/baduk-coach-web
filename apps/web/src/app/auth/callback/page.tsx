import type { Metadata } from 'next';

import { AuthCallback } from '@/app/auth/callback/_components/AuthCallback';

export const metadata: Metadata = { title: '로그인 | 다음 한 수', robots: { index: false } };

/** 구글 로그인을 마치고 돌아오는 곳 (Supabase Auth 의 Redirect URL) */
export default function AuthCallbackPage() {
  return <AuthCallback />;
}
