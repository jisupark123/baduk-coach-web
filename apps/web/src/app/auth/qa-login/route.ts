import { NextResponse } from 'next/server';

import { isQaLoginEnabled, QA_PASSWORD, qaAccount } from '@/features/auth/qa-login';
import { safeNextPath } from '@/features/auth/safe-next';
import { createClient } from '@/shared/lib/supabase/server';

/**
 * QA 로그인 — `GET /auth/qa-login?as=<이름>&next=<경로>`.
 *
 * 로컬 스택은 Google OAuth 가 없으면 게스트만 되고 게스트는 방을 만들 수 없다. 사람(주소창)·브라우저 자동화 에이전트·Playwright 가
 * 같은 방법으로 "방을 만들 수 있는 정식 회원"이 되도록, QA 계정(`qa-<이름>@next-hansu.test`)으로 이메일 로그인해 세션 쿠키를 심고 `next`로 보낸다.
 * 계정이 없으면 가입부터 한다(로컬 GoTrue 는 이메일 확인이 꺼져 있어 가입 즉시 세션이 나온다 — apps/server/supabase/config.toml).
 *
 * 이중 차단(src/features/auth/qa-login.ts 의 isQaLoginEnabled) — 하나라도 아니면 404 로 경로가 없는 것처럼 보인다.
 * 1. 서버 전용 환경변수 `QA_LOGIN=1`: scripts/dev/dev.mjs 가 로컬 스택용 `next dev`에만 넘긴다. `pnpm dev:remote`·운영 배포에는 없다.
 * 2. `NEXT_PUBLIC_SUPABASE_URL` 호스트가 127.0.0.1·localhost: 1번이 잘못 켜져도 운영 Supabase 에 고정 비밀번호 계정을 만들지 않는다.
 */
export async function GET(request: Request) {
  const enabled = isQaLoginEnabled({
    QA_LOGIN: process.env.QA_LOGIN,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });

  if (!enabled) return new NextResponse(null, { status: 404 });

  const { searchParams, origin } = new URL(request.url);
  const account = qaAccount(searchParams.get('as'));

  if (!account) return new NextResponse('as 는 소문자·숫자·하이픈 1~32자여야 합니다.', { status: 400 });

  const next = safeNextPath(searchParams.get('next'));
  // 세션 쿠키는 서버 클라이언트가 심는다 — cookieOptions(체크아웃별 쿠키 이름)가 브라우저·proxy 와 같다
  const supabase = await createClient();
  const credentials = { email: account.email, password: QA_PASSWORD };

  const signIn = await supabase.auth.signInWithPassword(credentials);

  if (signIn.error?.code === 'invalid_credentials') {
    // 처음 쓰는 이름 — 가입 메타데이터 name 을 handle_new_user 트리거가 닉네임으로 옮긴다
    const signUp = await supabase.auth.signUp({ ...credentials, options: { data: { name: account.nickname } } });

    if (signUp.error || !signUp.data.session) {
      return new NextResponse(`QA 계정을 만들지 못했습니다: ${signUp.error?.message ?? '세션 없음'}`, { status: 500 });
    }
  } else if (signIn.error) {
    return new NextResponse(`QA 로그인에 실패했습니다: ${signIn.error.message}`, { status: 500 });
  }

  return NextResponse.redirect(`${origin}${next}`);
}
