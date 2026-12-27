import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // 레포 안의 공유 패키지(packages/*)는 빌드하지 않은 TS 소스를 그대로 내보낸다 — Next 가 앱 코드처럼 컴파일하게 한다
  // (packages/contracts/README.md)
  transpilePackages: ['@next-hansu/contracts'],
  // 서버 없이 정적 파일만 Cloudflare Pages 에 올린다. 서버 액션, 쿠키 읽기, 동적 라우트([id])는 쓸 수 없다 (docs/DEPLOY.md)
  output: 'export',
  // 이미지를 줄여 주는 서버가 없다. public/ 에 넣기 전에 직접 줄인다
  images: { unoptimized: true },
};

export default nextConfig;
