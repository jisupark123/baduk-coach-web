/**
 * migrate.mjs 의 판정 함수 단위 테스트(Supabase·네트워크를 부르지 않는다). apps/server 의 `pnpm test`로 돈다.
 * 최우선 제약: 확인한 뒤 대상이 바뀌면 토큰이 달라져야 하고, 원격과 이력이 어긋나면 그것을 드러내야 한다.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { diffMigrations, isDbPush, isProjectRef, parseMigrationFile, planToken } from './migrate.mjs';

const A = { file: '20261208122934_room_mode_exclusive.sql', sql: 'select 1;' };
const B = { file: '20261209120000_member_color_palette.sql', sql: 'select 2;' };
const C = { file: '20261209140000_user_board_preferences.sql', sql: 'select 3;' };

describe('parseMigrationFile', () => {
  it('버전과 이름으로 나눈다', () => {
    assert.deepEqual(parseMigrationFile(B.file), { version: '20261209120000', name: 'member_color_palette' });
  });

  it('형식이 다른 파일은 null', () => {
    assert.equal(parseMigrationFile('README.md'), null);
    assert.equal(parseMigrationFile('notes.sql'), null);
  });
});

describe('diffMigrations', () => {
  it('원격에 없는 로컬 마이그레이션을 버전 순으로 pending 에 담는다', () => {
    const { pending, remoteOnly } = diffMigrations([C, A, B], [{ version: '20261208122934', name: 'room_mode_exclusive' }]);

    assert.deepEqual(
      pending.map((m) => m.file),
      [B.file, C.file],
    );
    assert.deepEqual(remoteOnly, []);
  });

  it('모두 적용됐으면 pending 이 비어 있다', () => {
    const remote = [A, B].map((m) => parseMigrationFile(m.file));

    assert.deepEqual(diffMigrations([A, B], remote).pending, []);
  });

  it('원격에만 있는 이력을 remoteOnly 로 드러낸다', () => {
    const { remoteOnly } = diffMigrations([A], [{ version: '20261208122934' }, { version: '20261210000000', name: 'other' }]);

    assert.deepEqual(remoteOnly, [{ version: '20261210000000', name: 'other' }]);
  });

  it('형식이 다른 파일은 무시한다', () => {
    assert.deepEqual(diffMigrations([{ file: 'notes.sql', sql: '' }], []).pending, []);
  });
});

describe('planToken', () => {
  it('같은 대상이면 같은 토큰', () => {
    assert.equal(planToken([B, C]), planToken([{ ...B }, { ...C }]));
  });

  it('SQL 이 바뀌면 토큰이 바뀐다', () => {
    assert.notEqual(planToken([B, C]), planToken([B, { ...C, sql: 'drop table x;' }]));
  });

  it('대상이 늘면 토큰이 바뀐다', () => {
    assert.notEqual(planToken([B]), planToken([B, C]));
  });

  it('12자리 hex', () => {
    assert.match(planToken([B]), /^[0-9a-f]{12}$/);
  });
});

describe('isDbPush', () => {
  it('db push 를 잡는다(앞에 전역 플래그가 와도)', () => {
    assert.equal(isDbPush(['db', 'push']), true);
    assert.equal(isDbPush(['db', 'push', '--linked', '--yes']), true);
    assert.equal(isDbPush(['--debug', 'db', 'push']), true);
    assert.equal(isDbPush(['--workdir', '.', 'db', 'push']), true);
  });

  it('다른 명령은 통과', () => {
    assert.equal(isDbPush(['db', 'reset']), false);
    assert.equal(isDbPush(['migration', 'up', '--local']), false);
    assert.equal(isDbPush(['gen', 'types', '--local']), false);
    assert.equal(isDbPush([]), false);
  });
});

describe('isProjectRef', () => {
  it('원격 project ref 형식만 통과', () => {
    assert.equal(isProjectRef('tfuubfnsbrkwsvhfttgq'), true);
    assert.equal(isProjectRef('baduk-coach-web'), false);
    assert.equal(isProjectRef(''), false);
  });
});
