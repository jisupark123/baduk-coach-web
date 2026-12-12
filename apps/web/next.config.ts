import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // 레포 안의 공유 패키지(packages/*)는 빌드하지 않은 TS 소스를 그대로 내보낸다 — Next 가 앱 코드처럼 컴파일하게 한다
  // (packages/contracts/README.md)
  transpilePackages: ['@baduk-coach/contracts'],
};

export default nextConfig;
