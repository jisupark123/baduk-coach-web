import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// 경로 별칭은 tsconfig.json 의 paths 와 같게 둔다
export default defineConfig({
  resolve: {
    alias: {
      '@test': fileURLToPath(new URL('test', import.meta.url)),
      '@': fileURLToPath(new URL('src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
  },
});
