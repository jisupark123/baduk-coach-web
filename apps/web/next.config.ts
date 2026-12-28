import type { NextConfig } from 'next';

// 레포 루트의 `pnpm dev -- --tailscale`만 넘긴다(docs/LOCAL_DEV.md §9)
const tailscaleOrigin = process.env.TAILSCALE_WEB_ORIGIN;

const nextConfig: NextConfig = {
  // 레포 안의 공유 패키지(packages/*)는 빌드하지 않은 TS 소스를 그대로 내보낸다 — Next 가 앱 코드처럼 컴파일하게 한다
  // (packages/contracts/README.md)
  transpilePackages: ['@next-hansu/contracts'],
  // 서버 없이 정적 파일만 Cloudflare Pages 에 올린다. 서버 액션, 쿠키 읽기, 동적 라우트([id])는 쓸 수 없다 (docs/DEPLOY.md)
  output: 'export',
  // 이미지를 줄여 주는 서버가 없다. public/ 에 넣기 전에 직접 줄인다
  images: { unoptimized: true },
  // 폰에서 tailnet 주소로 열 때 dev 서버의 /_next 요청(HMR 등)을 허용한다
  ...(tailscaleOrigin ? { allowedDevOrigins: [new URL(tailscaleOrigin).hostname] } : {}),
};

export default nextConfig;
