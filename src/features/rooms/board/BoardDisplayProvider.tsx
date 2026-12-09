'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { saveBoardPreferences, type BoardPreferences } from '@/features/rooms/api/board-preferences';

/**
 * 반상 표시 설정 — 내 화면에만 적용되는 보기 옵션이다. 방이 아니라 사람에 붙으므로 유저별로 DB 에 저장하고
 * (`user_board_preferences`) 어느 방에 들어가도 같은 설정으로 보인다.
 *
 * 수순 표시는 원본 기보 · 놓아보기에서 따로 켜고 끈다. 둘 다 기본은 꺼져 있다 — 마지막 수 표식으로 충분하다.
 * 놓아보기의 사용자 구분 테두리도 기본은 꺼 두고, 필요한 사람만 켠다.
 */
type BoardDisplayValue = {
  /** 원본 기보에서 돌 위 수순 번호 */
  mainSequenceNumbers: boolean;
  setMainSequenceNumbers: (on: boolean) => void;
  /** 놓아보기에서 돌 위 수순 번호 */
  variationSequenceNumbers: boolean;
  setVariationSequenceNumbers: (on: boolean) => void;
  /** 놓아보기에서 돌 테두리를 둔 사람 색으로 칠한다 */
  actorColors: boolean;
  setActorColors: (on: boolean) => void;
};

const BoardDisplayContext = createContext<BoardDisplayValue | null>(null);

export function BoardDisplayProvider({ initial, children }: { initial: BoardPreferences; children: ReactNode }) {
  const [preferences, setPreferences] = useState(initial);
  // 저장할 다음 값을 만들 때 쓰는 최신 값. 상태 갱신 함수 안에서 저장을 부르면 StrictMode 가 두 번 부른다
  const latestRef = useRef(initial);
  // 연달아 누르면 저장 응답이 순서대로 오지 않을 수 있다 — 마지막 저장의 실패만 되돌린다
  const saveSeqRef = useRef(0);

  // 낙관적 — 화면부터 바꾸고 저장한다. 실패하면 바꾸기 전 값으로 되돌린다
  const update = useCallback((patch: Partial<BoardPreferences>) => {
    const previous = latestRef.current;
    const next = { ...previous, ...patch };
    const seq = (saveSeqRef.current += 1);

    latestRef.current = next;
    setPreferences(next);

    void saveBoardPreferences(next)
      .catch(() => ({ ok: false as const }))
      .then((result) => {
        if (result.ok || seq !== saveSeqRef.current) return;

        latestRef.current = previous;
        setPreferences(previous);
        toast.error('표시 설정을 저장하지 못했습니다.');
      });
  }, []);

  const value = useMemo(
    () => ({
      mainSequenceNumbers: preferences.mainSequenceNumbers,
      setMainSequenceNumbers: (on: boolean) => update({ mainSequenceNumbers: on }),
      variationSequenceNumbers: preferences.variationSequenceNumbers,
      setVariationSequenceNumbers: (on: boolean) => update({ variationSequenceNumbers: on }),
      actorColors: preferences.variationActorColors,
      setActorColors: (on: boolean) => update({ variationActorColors: on }),
    }),
    [preferences, update],
  );

  return <BoardDisplayContext.Provider value={value}>{children}</BoardDisplayContext.Provider>;
}

export function useBoardDisplay() {
  const value = useContext(BoardDisplayContext);

  if (!value) throw new Error('useBoardDisplay 는 BoardDisplayProvider 안에서만 쓸 수 있습니다.');

  return value;
}
