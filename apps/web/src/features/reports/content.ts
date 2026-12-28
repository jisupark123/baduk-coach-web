/**
 * 리포트 본문의 모양과 검사. `reports.content`(jsonb)의 정본이다.
 * 빌드 때 도는 서버 컴포넌트에서도 쓸 수 있게 `@dodagames/go` 를 가져오지 않는다 (서버 그래프에 들이면 렌더가 죽는다).
 */

export type ReportStone = 'BLACK' | 'WHITE';
export type ReportMove = { y: number; x: number; stone: ReportStone };

/** 참고도 — 원본 수순의 `fromMove` 수까지 둔 판에서 이어지는 수순 */
export type ReportVariation = { id: string; fromMove: number; moves: ReportMove[]; comment: string };

/** 중요한 장면 — 원본 수순의 `moveNumber` 수를 둔 판과 설명 */
export type ReportScene = {
  id: string;
  moveNumber: number;
  comment: string;
  variations: ReportVariation[];
};

export type ReportContent = { scenes: ReportScene[]; summary: string; studyPlan: string };

export const EMPTY_CONTENT: ReportContent = { scenes: [], summary: '', studyPlan: '' };

/** 편집 화면에서 고칠 수 있는 것. 임시저장하고 게시하는 단위다 */
export type ReportInput = {
  title: string;
  playerBlack: string;
  playerWhite: string;
  result: string;
  content: ReportContent;
};

export const toReportInput = ({ title, playerBlack, playerWhite, result, content }: ReportInput): ReportInput => ({
  title,
  playerBlack,
  playerWhite,
  result,
  content,
});

/** 대국자와 결과 한 줄. 비어 있는 것은 뺀다 */
export function reportInfoLine(info: { playerBlack: string; playerWhite: string; result: string }): string {
  const { playerBlack, playerWhite, result } = info;

  return [playerBlack && `흑 ${playerBlack}`, playerWhite && `백 ${playerWhite}`, result].filter(Boolean).join(' · ');
}

/** 입력 상한. 화면의 maxLength 와 서버 검사가 같은 값을 쓴다 */
export const LIMITS = {
  title: 100,
  player: 50,
  scenes: 30,
  variations: 10,
  moves: 100,
  comment: 3000,
  longText: 10_000,
} as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;

const isIndex = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;

/** 배열의 모든 항목을 읽는다. 하나라도 틀리거나 `max`개를 넘으면 null */
function parseList<T>(value: unknown, max: number, parse: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > max) return null;

  const items = value.map(parse);

  return items.every((item) => item !== null) ? (items as T[]) : null;
}

function parseMove(value: unknown): ReportMove | null {
  if (!isRecord(value) || !isIndex(value.y, 18) || !isIndex(value.x, 18)) return null;
  if (value.stone !== 'BLACK' && value.stone !== 'WHITE') return null;

  return { y: value.y, x: value.x, stone: value.stone };
}

function parseVariation(value: unknown): ReportVariation | null {
  if (!isRecord(value) || !isText(value.id, 50) || !isIndex(value.fromMove, 1000)) return null;
  if (!isText(value.comment, LIMITS.comment)) return null;

  const moves = parseList(value.moves, LIMITS.moves, parseMove);

  return moves && { id: value.id, fromMove: value.fromMove, moves, comment: value.comment };
}

function parseScene(value: unknown): ReportScene | null {
  if (!isRecord(value) || !isText(value.id, 50) || !isIndex(value.moveNumber, 1000)) return null;
  if (!isText(value.comment, LIMITS.comment)) return null;

  const variations = parseList(value.variations, LIMITS.variations, parseVariation);

  return (
    variations && {
      id: value.id,
      moveNumber: value.moveNumber,
      comment: value.comment,
      variations,
    }
  );
}

/** 밖에서 온 값을 본문으로 읽는다. 모양이 다르거나 상한을 넘으면 null */
export function parseReportContent(value: unknown): ReportContent | null {
  if (!isRecord(value) || !isText(value.summary, LIMITS.longText) || !isText(value.studyPlan, LIMITS.longText)) {
    return null;
  }

  const scenes = parseList(value.scenes, LIMITS.scenes, parseScene);

  return scenes && { scenes, summary: value.summary, studyPlan: value.studyPlan };
}

/** DB(jsonb)를 다녀오면 키 순서가 바뀐다. 같은 순서로 다시 만들어 견준다 */
const inputKey = ({ title, playerBlack, playerWhite, result, content }: ReportInput) =>
  JSON.stringify([
    ...[title, playerBlack, playerWhite, result].map((value) => value.trim()),
    parseReportContent(content),
  ]);

/** 두 내용이 같은가. 제목과 이름의 앞뒤 공백은 저장할 때 지우므로 보지 않는다 */
export const isSameInput = (a: ReportInput, b: ReportInput) => inputKey(a) === inputKey(b);

/** 홈에서 미리 보여 줄 장면 — 참고도가 있는 첫 장면, 없으면 첫 장면. 참고도는 하나만 남긴다 */
export function previewScene({ scenes }: ReportContent): ReportScene | null {
  const scene = scenes.find(({ variations }) => variations.length > 0) ?? scenes[0];

  return scene ? { ...scene, variations: scene.variations.slice(0, 1) } : null;
}

const lacksComment = ({ comment }: ReportScene) => !comment.trim();
const lacksMoves = ({ variations }: ReportScene) => variations.some(({ moves }) => moves.length === 0);

/** 공개하기 전에 더 채워야 하는 장면인가 */
export const isSceneIncomplete = (scene: ReportScene) => lacksComment(scene) || lacksMoves(scene);

/** 공개하려면 더 채워야 하는 것. 비어 있으면 공개할 수 있다 */
export function missingForPublish({ scenes, summary, studyPlan }: ReportContent): string[] {
  return [
    ...(scenes.length === 0 ? ['중요한 장면'] : []),
    ...(scenes.some(lacksComment) ? ['장면 설명'] : []),
    ...(scenes.some(lacksMoves) ? ['참고도의 수순'] : []),
    ...(!summary.trim() ? ['총평'] : []),
    ...(!studyPlan.trim() ? ['공부 방향'] : []),
  ];
}
