import { describe, expect, it } from 'vitest';

import { pickSuccessor } from '@/features/rooms/succession';

const member = (userId: string, role = 'editor') => ({ userId, role });

describe('pickSuccessor', () => {
  // [설명, 멤버, 접속자, 방장, 기대값]
  const cases: [string, { userId: string; role: string }[], string[], string, string | null][] = [
    ['방장은 후보에서 제외한다', [member('a'), member('b')], ['a', 'b'], 'a', 'b'],
    ['오프라인 멤버는 건너뛴다', [member('a'), member('b'), member('c')], ['a', 'c'], 'a', 'c'],
    ['viewer 는 건너뛴다', [member('a'), member('b', 'viewer'), member('c')], ['a', 'b', 'c'], 'a', 'c'],
    ['입장 순서가 앞선 사람이 먼저다', [member('a'), member('b'), member('c')], ['c', 'b'], 'a', 'b'],
    ['방장뿐이면 아무도 없다', [member('a')], ['a'], 'a', null],
    ['다른 멤버가 모두 오프라인이면 아무도 없다', [member('a'), member('b')], ['a'], 'a', null],
    ['다른 멤버가 모두 viewer 면 아무도 없다', [member('a'), member('b', 'viewer')], ['a', 'b'], 'a', null],
  ];

  it.each(cases)('%s', (_name, members, onlineIds, ownerId, expected) => {
    expect(pickSuccessor({ members, onlineIds: new Set(onlineIds), ownerId })).toBe(expected);
  });
});
