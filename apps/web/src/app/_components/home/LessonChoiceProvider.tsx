'use client';

import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

type LessonChoiceValue = { choice: string; setChoice: (choice: string) => void };

const LessonChoiceContext = createContext<LessonChoiceValue | null>(null);

/** 수업료 카드에서 고른 레슨을 신청 양식에 이어 준다 */
export function LessonChoiceProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState('');
  const value = useMemo(() => ({ choice, setChoice }), [choice]);

  return <LessonChoiceContext value={value}>{children}</LessonChoiceContext>;
}

export function useLessonChoice() {
  const value = useContext(LessonChoiceContext);

  if (!value) throw new Error('useLessonChoice 는 LessonChoiceProvider 안에서만 쓸 수 있다');

  return value;
}
