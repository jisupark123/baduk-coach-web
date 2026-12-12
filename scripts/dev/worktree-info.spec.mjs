/**
 * worktree-info.mjs 의 이름 규칙 단위 테스트(git·Docker 를 부르지 않는다). 레포 루트의 `pnpm test:scripts`로 돈다.
 * 최우선 제약: worktree 프로젝트 ID 가 Supabase CLI 의 길이 상한을 넘지 않아야 한다 — 넘으면 CLI 가 잘라 붙인 컨테이너·라벨과 어긋난다.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MAX_PROJECT_ID_LENGTH, MAX_SLOT, slugify, WORKTREE_PROJECT_PREFIX } from './worktree-info.mjs';

describe('slugify', () => {
  it('소문자·숫자·밑줄만 남긴다', () => {
    assert.equal(slugify('feat/Board-Mode'), 'feat_board_mode');
  });

  it('남는 글자가 없으면 wt', () => {
    assert.equal(slugify('///'), 'wt');
  });

  it('긴 브랜치명은 줄이되 브랜치마다 다르다', () => {
    const a = slugify('worktree-agent-a0d79cb3210dad863');
    const b = slugify('worktree-agent-a0da13b35e921d5a7');

    assert.notEqual(a, b);
    assert.match(a, /^[a-z0-9_]+$/);
  });

  it('slot 접미사가 붙어도 프로젝트 ID 가 CLI 상한을 넘지 않는다', () => {
    for (const branch of [
      'main',
      'worktree-agent-a0d79cb3210dad863',
      'x'.repeat(200),
      'feat/아주-긴-한글-브랜치-이름-abc',
    ]) {
      const projectId = `${WORKTREE_PROJECT_PREFIX}${slugify(branch)}_${MAX_SLOT}`;

      assert.ok(projectId.length <= MAX_PROJECT_ID_LENGTH, `${projectId} (${projectId.length}자)`);
    }
  });
});
