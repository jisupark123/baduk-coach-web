/**
 * 운영 서비스와 함께 쓰는 리눅스 서버에서 상한·잠금을 거치지 않은 실행을 막는다(shared-host.sh 의 `assert`).
 * 그 서버가 아니면(shared-host.sh setup 을 하지 않은 머신·CI) 아무것도 하지 않는다.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

/** @param {'dev' | 'stack'} kind dev: dev 서버 전체, stack: Supabase 스택만 */
export function assertSharedHost(kind) {
  if (process.platform !== 'linux') return;
  const { status } = spawnSync(join(import.meta.dirname, 'shared-host.sh'), ['assert', kind], { stdio: 'inherit' });
  if (status !== 0) process.exit(1);
}
