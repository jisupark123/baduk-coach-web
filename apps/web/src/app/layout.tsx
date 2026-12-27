import '@/styles/globals.css';

import type { Metadata } from 'next';
import { Geist, Geist_Mono, Manrope, Inter, Noto_Sans_KR, Noto_Serif_KR } from 'next/font/google';

import { Providers } from '@/app/providers';
import { SITE_NAME, SITE_URL } from '@/shared/utils/site';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const manrope = Manrope({
  variable: '--font-manrope',
  subsets: ['latin'],
});

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
});

// 홈(과외 소개)의 한글 글꼴 — 제목은 명조, 본문은 고딕 (docs/marketing/DESIGN_DIRECTION.md)
const notoSerifKr = Noto_Serif_KR({
  variable: '--font-noto-serif-kr',
  subsets: ['latin'],
  weight: ['700'],
});

const notoSansKr = Noto_Sans_KR({
  variable: '--font-noto-sans-kr',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  // 공유 이미지(opengraph-image.png)의 주소는 https 로 시작하는 전체 주소여야 한다
  metadataBase: new URL(SITE_URL),
  title: '다음 한 수 | 온라인 바둑 과외',
  description: '온라인 바둑 과외예요. 사범님이 바로 앞에 앉아 있는 것처럼, 같은 판에서 함께 놓아 보며 배워요.',
  // 제목과 설명은 적지 않는다. 비워 두면 페이지마다 자기 제목과 설명이 들어간다
  // canonical 과 og:url 도 여기 두지 않는다. 초대·리포트처럼 쿼리로 여는 링크가 값이 빠진 주소로 합쳐질 수 있다
  openGraph: { type: 'website', siteName: SITE_NAME, locale: 'ko_KR' },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // TODO: 추후 next-themes를 사용하여 다크모드/라이트모드 전환 기능 추가
    // data-scroll-behavior — 홈의 부드러운 스크롤을 페이지를 옮길 때는 끄도록 Next.js 에 알린다
    <html lang='ko' className='dark' data-scroll-behavior='smooth'>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${manrope.variable} ${inter.variable} ${notoSerifKr.variable} ${notoSansKr.variable} overflow-x-hidden antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
