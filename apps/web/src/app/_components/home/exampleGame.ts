import { scene } from '@/app/_components/home/boardScene';

/**
 * 홈의 바둑판 그림에 쓰는 가상의 판. 그림마다 값이 따로라서, 하나를 고쳐도 다른 그림은 그대로다.
 *
 * - `sgf`: 놓여 있는 돌과 변화도. 마지막 수까지 둔 판을 그린다. 갈래는 첫 갈래만 읽는다
 * - `variationFrom`: 이 수부터 순서가 적힌 변화도로 그린다. 없으면 모든 수를 놓여 있는 돌로 그린다
 * - `variationBy`: 변화도의 첫 수를 둔 사람. 이후 번갈아 두며 테두리 색이 된다(사범님 분홍, 나 파랑)
 * - `cols` · `rows`: 왼쪽 위 귀퉁이부터 보이는 줄 수. 벗어난 돌은 그리지 않는다
 * - `cursors`: 마우스 위치. 소수로 적으면 줄 사이에 놓인다. 사범님과 나를 하나씩만 둔다
 * - `mark`: 점선 동그라미로 짚은 자리, `aiMove`: AI 가 추천한 자리
 * - `cursors` · `mark` · `aiMove` 의 좌표는 왼쪽 위 귀퉁이가 [0, 0] 인 [가로, 세로]
 * - `label`: 스크린 리더가 읽는 설명. 그림의 내용이 달라지면 함께 고친다
 */

// 첫 화면 — "바둑은 많이 두는데 기력이 그대로인가요?"
export const HERO_BOARD = scene({
  cols: 9,
  rows: 7,
  sgf: '(;FF[4]GM[1]SZ[19]AP[DodaGo:1.0]KM[6.5]RU[Korean];B[dd];W[cc];B[cd];W[dc];B[fc];W[fb];B[gb];W[ec];B[fd];W[ed];B[ee];W[de])',
  variationFrom: 10,
  variationBy: 'teacher',
  cursors: [
    { at: [4.3, 5.4], by: 'teacher', label: '사범님' },
    { at: [7.2, 4.2], by: 'student', label: '나' },
  ],
  label: '사범님과 내가 같은 바둑판에 번갈아 수를 놓아 보는 모습',
});

// "AI는 좋은 수를 보여 주지만, 이유는 말해 주지 않아요"
export const AI_BOARD = scene({
  cols: 9,
  rows: 7,
  sgf: '(;SZ[19]AB[dc][cb][fc]AW[dd][cc][cf])',
  aiMove: [1, 1],
  label: 'AI가 추천한 자리만 표시된 바둑판',
});

// 수업 방식 비교 — 기존 방식(단순 화면 공유). 무채색으로 그리고 커서 이름표는 나오지 않는다
export const SCREEN_SHARE_BOARD = scene({
  cols: 9,
  rows: 7,
  sgf: '(;FF[4]GM[1]SZ[19]AP[DodaGo:1.0]KM[6.5]RU[Korean];B[dd];W[cc];B[cd];W[dc];B[fc];W[fb];B[gb];W[ec];B[fd];W[ed];B[ee];W[de])',
  variationFrom: 12,
  variationBy: 'teacher',
  cursors: [{ at: [5.4, 4.4], by: 'teacher', label: '사범님' }],
  label: '사범님만 수를 놓는, 사범님 화면 속 바둑판',
});

// 수업 방식 비교 — 우리 방식. 커서는 방금 놓은 돌 옆에 두고, 이름표가 돌을 가리지 않게 한다
export const TOGETHER_BOARD = scene({
  cols: 9,
  rows: 7,
  sgf: '(;FF[4]GM[1]SZ[19]AP[DodaGo:1.0]KM[6.5]RU[Korean];B[dd];W[cc];B[cd];W[dc];B[fc];W[fb];B[gb];W[ec];B[fd];W[ed];B[ee];W[de])',
  variationFrom: 10,
  variationBy: 'teacher',
  cursors: [
    { at: [3.2, 5.4], by: 'teacher', label: '사범님' },
    { at: [6.1, 4.6], by: 'student', label: '나' },
  ],
  label: '사범님과 내가 같은 바둑판에 번갈아 수를 놓는 모습',
});

// 레슨 순서 1 — "복기할 판을 준비해요"
export const STEP_PREPARE_BOARD = scene({
  cols: 9,
  rows: 7,
  sgf: '(;SZ[19]AB[dc][cb][fc]AW[dd][cc][cf])',
  label: '복기할 판이 놓인 바둑판',
});

// 레슨 순서 2 — "같은 판에서 복기해요"
export const STEP_REVIEW_BOARD = scene({
  cols: 9,
  rows: 7,
  sgf: '(;SZ[19]AB[dc][cb][fc]AW[dd][cc][cf])',
  cursors: [
    { at: [4.4, 3.4], by: 'teacher', label: '사범님' },
    { at: [7.2, 2.6], by: 'student', label: '나' },
  ],
  label: '사범님과 나의 커서가 함께 보이는 복기실 바둑판',
});

// 레슨 순서 3 — "짚어 주고, 함께 놓아 봐요". 내가 먼저 놓고 사범님이 이어서 놓는 순서
export const STEP_TRY_BOARD = scene({
  cols: 9,
  rows: 7,
  sgf: '(;SZ[19]AB[dc][cb][fc]AW[dd][cc][cf];W[ec])',
  variationFrom: 1,
  variationBy: 'teacher',
  label: '사범님과 내가 번갈아 놓은 수에 순서가 적힌 바둑판',
});

// 레슨 순서 4 — "공부 방향을 정해 줘요"
export const STEP_STUDY_BOARD = scene({
  cols: 9,
  rows: 7,
  sgf: '(;SZ[19]AB[dc][cb][fc]AW[dd][cc][cf])',
  mark: [1, 1],
  label: '다시 볼 자리가 표시된 바둑판',
});

// 기보 리포트 소개 — 공개한 견본이 없을 때만 보인다
export const REPORT_BOARD = scene({
  cols: 9,
  rows: 7,
  sgf: '(;SZ[19]AB[dd][cd][ec][cf][gc]AW[cc][dc][eb][bd][gg][ig])',
  mark: [5, 4],
  label: '사범님이 중요한 자리를 표시한 바둑판',
});
