import '@/styles/globals.css';

import type { Metadata } from 'next';
import { Geist, Geist_Mono, Manrope, Inter } from 'next/font/google';

import { Providers } from '@/app/providers';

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

export const metadata: Metadata = {
  title: '바둑 코치',
  description: '실시간으로 함께 두고 검토하는 바둑 복기실',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // TODO: 추후 next-themes를 사용하여 다크모드/라이트모드 전환 기능 추가
    <html lang='ko' className='dark'>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${manrope.variable} ${inter.variable} overflow-x-hidden antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
