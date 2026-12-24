import type { FigureCursor, VariationStone } from '@/app/_components/home/GoBoardFigure';

// 그림에 쓰는 가상의 판 — 왼쪽 위 귀퉁이 기준 좌표
export const BLACK = [
  [3, 3],
  [2, 3],
  [4, 2],
  [2, 5],
  [6, 2],
  [9, 3],
  [3, 8],
  [10, 6],
  [13, 2],
  [15, 4],
] as const;
export const WHITE = [
  [2, 2],
  [3, 2],
  [4, 1],
  [1, 3],
  [6, 6],
  [8, 6],
  [12, 4],
  [15, 2],
  [16, 3],
] as const;
export const VARIATIONS: readonly VariationStone[] = [
  { at: [5, 4], stone: 'black', by: 'teacher', order: 1 },
  { at: [5, 5], stone: 'white', by: 'student', order: 2 },
  { at: [4, 5], stone: 'black', by: 'teacher', order: 3 },
];
export const TEACHER_CURSOR: FigureCursor = { at: [4.3, 5.4], by: 'teacher', label: '사범님' };
export const STUDENT_CURSOR: FigureCursor = { at: [7.2, 4.2], by: 'student', label: '나' };
