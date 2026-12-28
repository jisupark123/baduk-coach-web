import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { QaLogin } from '@/app/auth/qa-login/_components/QaLogin';
import { isQaLoginEnabled } from '@/features/auth/qa-login';

export const metadata: Metadata = { title: 'QA 로그인 | 다음 한 수', robots: { index: false } };

/**
 * QA 로그인 — `/auth/qa-login?as=<이름>&next=<경로>`.
 *
 * 로컬 스택은 Google OAuth 가 없으면 게스트만 되고 게스트는 방을 만들 수 없다. 사람(주소창)·브라우저 자동화 에이전트·Playwright 가
 * 같은 방법으로 "방을 만들 수 있는 정식 회원"이 되도록, QA 계정(`qa-<이름>@next-hansu.test`)으로 이메일 로그인해 `next`로 보낸다.
 * 계정이 없으면 가입부터 한다(로컬 GoTrue 는 이메일 확인이 꺼져 있어 가입 즉시 세션이 나온다 — apps/server/supabase/config.toml).
 *
 * 이중 차단(src/features/auth/qa-login.ts 의 isQaLoginEnabled) — 하나라도 아니면 404 로 경로가 없는 것처럼 보인다.
 * 1. 서버 전용 환경변수 `QA_LOGIN=1`: scripts/dev/dev.mjs 가 로컬 스택용 `next dev`에만 넘긴다. `pnpm dev:remote`·운영 빌드에는 없다.
 * 2. `NEXT_PUBLIC_SUPABASE_URL` 호스트가 127.0.0.1·localhost·`*.ts.net`(tailnet 에 연 로컬 스택): 1번이 잘못 켜져도 운영 Supabase 에 고정 비밀번호 계정을 만들지 않는다.
 */
export default function QaLoginPage() {
  const isEnabled = isQaLoginEnabled({
    QA_LOGIN: process.env.QA_LOGIN,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });

  if (!isEnabled) notFound();

  return <QaLogin />;
}
