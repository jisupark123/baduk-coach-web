import { describe, expect, it } from 'vitest';

import { mergeServerState } from '@/features/rooms/realtime/optimistic';

type State = { viewIndex: number; locked: boolean };

describe('mergeServerState', () => {
  it('진행 중인 쓰기가 없으면 서버 상태를 그대로 받는다', () => {
    const result = mergeServerState<State>({ viewIndex: 2, locked: false }, { viewIndex: 1, locked: true }, new Map());

    expect(result).toEqual({ state: { viewIndex: 1, locked: true }, masked: false });
  });

  it('쓰기가 진행 중인 필드는 뒤늦게 온 낡은 서버 값으로 되돌리지 않는다', () => {
    const result = mergeServerState<State>(
      { viewIndex: 2, locked: false },
      { viewIndex: 1, locked: true },
      new Map([['viewIndex', 1]]),
    );

    // 다른 필드는 서버 값을 받는다
    expect(result).toEqual({ state: { viewIndex: 2, locked: true }, masked: true });
  });

  it('지킨 필드의 서버 값이 로컬과 같으면 다시 맞출 필요가 없다', () => {
    const result = mergeServerState<State>(
      { viewIndex: 2, locked: false },
      { viewIndex: 2, locked: false },
      new Map([['viewIndex', 2]]),
    );

    expect(result.masked).toBe(false);
  });

  it('개수가 0 인 항목은 진행 중이 아니다', () => {
    const result = mergeServerState<State>(
      { viewIndex: 2, locked: false },
      { viewIndex: 1, locked: false },
      new Map([['viewIndex', 0]]),
    );

    expect(result).toEqual({ state: { viewIndex: 1, locked: false }, masked: false });
  });
});
