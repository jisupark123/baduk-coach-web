/**
 * worktree-info.mjs 의 이름 규칙 단위 테스트(git·Docker 를 부르지 않는다). 레포 루트의 `pnpm test:scripts`로 돈다.
 * 최우선 제약: worktree 프로젝트 ID 가 Supabase CLI 의 길이 상한을 넘지 않아야 한다 — 넘으면 CLI 가 잘라 붙인 컨테이너·라벨과 어긋난다.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  MAIN_PORTS,
  MAX_PROJECT_ID_LENGTH,
  MAX_SLOT,
  portsForSlot,
  slugify,
  WORKTREE_PROJECT_PREFIX,
} from './worktree-info.mjs';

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

describe('portsForSlot', () => {
  it('slot 0 은 메인 고정 포트다', () => {
    assert.deepEqual(portsForSlot(0), MAIN_PORTS);
  });

  it('체크아웃끼리 어떤 포트도 겹치지 않고, worktree 는 자기 10칸 블록 안에 있다', () => {
    const seen = new Map();

    for (let slot = 0; slot <= MAX_SLOT; slot++) {
      const ports = portsForSlot(slot);

      assert.deepEqual(Object.keys(ports).sort(), Object.keys(MAIN_PORTS).sort(), `slot ${slot} 의 포트 종류`);

      for (const [name, port] of Object.entries(ports)) {
        assert.ok(!seen.has(port), `slot ${slot} ${name} ${port} 가 ${seen.get(port)} 와 겹친다`);
        seen.set(port, `slot ${slot} ${name}`);

        if (slot > 0) assert.ok(port >= 30000 + slot * 10 && port < 30000 + slot * 10 + 10, `slot ${slot} ${name} ${port}`);
      }
    }
  });
});
