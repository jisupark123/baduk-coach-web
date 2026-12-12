/**
 * 빌드 정보. `pnpm build`(scripts/build.mjs)가 esbuild define 으로 __BUILD_VERSION__ 을 git 짧은 해시로 바꿔 넣는다.
 * 번들을 거치지 않는 실행(`pnpm dev`·테스트)에서는 정의되지 않으므로 'dev'다.
 */

// eslint-disable-next-line @typescript-eslint/naming-convention
declare const __BUILD_VERSION__: string | undefined;

export const BUILD_VERSION = typeof __BUILD_VERSION__ === 'string' ? __BUILD_VERSION__ : 'dev';
