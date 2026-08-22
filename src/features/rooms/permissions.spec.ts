import { describe, expect, it } from 'vitest';

import { canManageRoom, canPlay, type PermissionContext } from '@/features/rooms/permissions';

describe('canPlay — 역할 × 잠금 × 방장 조합', () => {
  // [role, locked, isOwner, 기대값]
  const cases: [PermissionContext['role'], boolean, boolean, boolean][] = [
    // 잠금 해제 — editor 는 방장이든 아니든 둘 수 있다
    ['editor', false, false, true],
    ['editor', false, true, true],
    // 잠금 — 방장만 둘 수 있다
    ['editor', true, false, false],
    ['editor', true, true, true],
    // viewer 는 잠금과 무관하게 못 둔다
    ['viewer', false, false, false],
    ['viewer', false, true, false],
    ['viewer', true, false, false],
    // 방장이라도 viewer 역할이면 막힌다 (SQL 의 m.role = 'editor' 조건과 동일)
    ['viewer', true, true, false],
  ];

  it.each(cases)('role=%s locked=%s isOwner=%s → %s', (role, locked, isOwner, expected) => {
    expect(canPlay({ role, locked, isOwner })).toBe(expected);
  });
});

describe('canManageRoom', () => {
  it('방장만 방을 관리한다', () => {
    expect(canManageRoom({ role: 'editor', locked: false, isOwner: true })).toBe(true);
    expect(canManageRoom({ role: 'editor', locked: false, isOwner: false })).toBe(false);
  });

  it('잠금 상태와 무관하다', () => {
    expect(canManageRoom({ role: 'viewer', locked: true, isOwner: true })).toBe(true);
  });
});
