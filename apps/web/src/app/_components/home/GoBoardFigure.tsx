/**
 * 홈의 수업 장면 그림 — 실제 복기실 화면이 아니라 정적인 SVG 다.
 * 판의 왼쪽 위 귀퉁이를 잘라 보여 준다. 19줄을 다 그리면 오른쪽 변도 그린다.
 */

type Point = readonly [x: number, y: number];
type Actor = 'teacher' | 'student';

export type VariationStone = { at: Point; stone: 'black' | 'white'; by: Actor; order: number };
export type FigureCursor = { at: Point; by: Actor; label: string };

export type GoBoardFigureProps = {
  /** 보이는 세로줄 · 가로줄 수 */
  cols: number;
  rows: number;
  black?: readonly Point[];
  white?: readonly Point[];
  variations?: readonly VariationStone[];
  cursors?: readonly FigureCursor[];
  /** 사범님이 짚은 자리 */
  mark?: Point;
  /** AI 가 추천한 자리 — 참가자가 아니므로 무채색으로 그린다 */
  aiMove?: Point;
  /** 남의 화면 속 판 — 나무색과 참가자 색, 커서 이름표를 빼고 무채색으로 그린다 */
  isMuted?: boolean;
  /** 스크린 리더가 읽는 그림 설명 */
  label: string;
};

const CELL = 40;
const PAD = 32;
const FULL_SIZE = 19;
const STAR_POINTS: readonly Point[] = [
  [3, 3],
  [9, 3],
  [15, 3],
  [3, 9],
  [9, 9],
];

// 참가자 색은 복기실의 멤버 색과 같은 계열을 쓴다 (docs/marketing/DESIGN_DIRECTION.md "색")
const ACTOR_STROKE: Record<Actor, string> = { teacher: 'stroke-pink-500', student: 'stroke-blue-500' };
const ACTOR_FILL: Record<Actor, string> = { teacher: 'fill-pink-500', student: 'fill-blue-500' };

const px = (index: number) => PAD + index * CELL;

export function GoBoardFigure({
  cols,
  rows,
  black = [],
  white = [],
  variations = [],
  cursors = [],
  mark,
  aiMove,
  isMuted = false,
  label,
}: GoBoardFigureProps) {
  const isFullWidth = cols === FULL_SIZE;
  const width = isFullWidth ? px(cols - 1) + PAD : px(cols);
  const height = px(rows);
  const lineEndX = isFullWidth ? width - PAD : width;

  const lineStroke = isMuted ? 'stroke-stone-500' : 'stroke-amber-900';

  const visible = ([x, y]: Point) => x < cols && y < rows;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role='img' aria-label={label} className='block h-auto w-full rounded-md'>
      {/* 나무색 — 팔레트에 맞는 색이 없어 흰 바탕 위에 반투명으로 겹쳐 낸다 */}
      <rect width={width} height={height} className='fill-white' />
      <rect width={width} height={height} className={isMuted ? 'fill-stone-300' : 'fill-yellow-700/50'} />

      {Array.from({ length: cols }, (_, i) => (
        <line
          key={`v${i}`}
          x1={px(i)}
          y1={PAD}
          x2={px(i)}
          y2={height}
          className={lineStroke}
          strokeWidth={i === 0 || (isFullWidth && i === cols - 1) ? 2 : 1}
        />
      ))}
      {Array.from({ length: rows }, (_, j) => (
        <line
          key={`h${j}`}
          x1={PAD}
          y1={px(j)}
          x2={lineEndX}
          y2={px(j)}
          className={lineStroke}
          strokeWidth={j === 0 ? 2 : 1}
        />
      ))}
      {STAR_POINTS.filter(visible).map(([x, y]) => (
        <circle
          key={`s${x}-${y}`}
          cx={px(x)}
          cy={px(y)}
          r={4}
          className={isMuted ? 'fill-stone-500' : 'fill-amber-900'}
        />
      ))}

      {black.filter(visible).map(([x, y]) => (
        <circle
          key={`b${x}-${y}`}
          cx={px(x)}
          cy={px(y)}
          r={18}
          className='fill-zinc-900 stroke-zinc-950'
          strokeWidth={2}
        />
      ))}
      {white.filter(visible).map(([x, y]) => (
        <circle
          key={`w${x}-${y}`}
          cx={px(x)}
          cy={px(y)}
          r={18}
          className='fill-white stroke-gray-300'
          strokeWidth={2}
        />
      ))}

      {mark && (
        <circle
          cx={px(mark[0])}
          cy={px(mark[1])}
          r={24}
          fill='none'
          className='stroke-emerald-800'
          strokeWidth={3}
          strokeDasharray='6 5'
        />
      )}

      {aiMove && (
        <g>
          <circle
            cx={px(aiMove[0])}
            cy={px(aiMove[1])}
            r={18}
            className='fill-stone-100 stroke-stone-700'
            strokeWidth={3}
            strokeDasharray='5 4'
          />
          <text
            x={px(aiMove[0])}
            y={px(aiMove[1]) + 5}
            textAnchor='middle'
            fontSize={15}
            fontWeight={700}
            className='fill-stone-800'
          >
            AI
          </text>
        </g>
      )}

      {variations.map(({ at: [x, y], stone, by, order }) => (
        <g key={`n${order}`}>
          <circle
            cx={px(x)}
            cy={px(y)}
            r={17}
            className={`${stone === 'black' ? 'fill-zinc-900' : 'fill-white'} ${isMuted ? 'stroke-zinc-900' : ACTOR_STROKE[by]}`}
            strokeWidth={4}
          />
          <text
            x={px(x)}
            y={px(y) + 6}
            textAnchor='middle'
            fontSize={17}
            fontWeight={700}
            className={stone === 'black' ? 'fill-zinc-200' : 'fill-zinc-800'}
          >
            {order}
          </text>
        </g>
      ))}

      {cursors.map(({ at: [x, y], by, label: name }) => {
        const tagWidth = 18 + name.length * 15;

        return (
          <g key={by}>
            <path
              d={`M${px(x)} ${px(y)} l0 26 l7 -7 l11 0 z`}
              className={`${isMuted ? 'fill-stone-600' : ACTOR_FILL[by]} stroke-white`}
              strokeWidth={2}
              strokeLinejoin='round'
            />
            {!isMuted && (
              <>
                <rect x={px(x) + 14} y={px(y) + 24} width={tagWidth} height={26} rx={13} className={ACTOR_FILL[by]} />
                <text
                  x={px(x) + 14 + tagWidth / 2}
                  y={px(y) + 42}
                  textAnchor='middle'
                  fontSize={14}
                  fontWeight={700}
                  className='fill-white'
                >
                  {name}
                </text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
