import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // 레포 안의 공유 패키지(packages/*)는 빌드하지 않은 TS 소스를 그대로 내보낸다 — Next 가 앱 코드처럼 컴파일하게 한다
  // (packages/contracts/README.md)
  transpilePackages: ['@next-hansu/contracts'],
  // 기보(최대 1MB)를 서버 액션으로 보낸다. 기본 한도가 1MB 라 다른 값과 함께 보내면 넘칠 수 있다
  experimental: { serverActions: { bodySizeLimit: '2mb' } },
};

export default nextConfig;
