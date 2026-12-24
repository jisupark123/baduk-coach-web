import { Move, SequenceHistory, Stone, type BoardRenderLayer, type RenderContext } from '@dodagames/go';

/** 돌 가운데 번호 — 한 자리 글자 크기(돌 지름 대비 비율) */
const ONE_DIGIT_RATIO = 0.46;
/** 돌 가운데 번호 — 두 자리 이상. 돌 안에서 답답하지 않도록 한 자리보다 작게 */
const MULTI_DIGIT_RATIO = 0.38;
/** 최근 수의 좌상단 작은 번호 — 글자 크기 */
const LATEST_RATIO = 0.36;
/** 최근 수의 좌상단 작은 번호 — 세 자리. 돌 밖으로 넘치지 않게 줄인다 */
const LATEST_THREE_DIGIT_RATIO = 0.28;
/** 최근 수 번호의 위치 — 돌 중심에서 번호 중심까지의 가로 · 세로 거리(반지름 대비). 좌상단 사분면 안쪽이다 */
const LATEST_OFFSET_RATIO = 0.3;
const FONT_WEIGHT = 600;
/** 앱 본문 글꼴(next/font 의 Geist) 을 가리키는 CSS 변수 */
const FONT_VARIABLE = '--font-geist-sans';
const FALLBACK_FONT = 'sans-serif';

/** 돌 가운데 번호의 글자 크기 — 자릿수에 따라 줄인다 */
export const sequenceNumberFontSize = (label: string, stoneSize: number) =>
  stoneSize * (label.length > 1 ? MULTI_DIGIT_RATIO : ONE_DIGIT_RATIO);

/** 최근 수 좌상단 번호의 글자 크기 — 세 자리부터 줄인다 */
export const latestNumberFontSize = (label: string, stoneSize: number) =>
  stoneSize * (label.length >= 3 ? LATEST_THREE_DIGIT_RATIO : LATEST_RATIO);

/** 최근 수 번호 — 돌 중심에서 번호 중심까지의 거리(px) */
export const latestNumberOffset = (stoneSize: number) => (stoneSize / 2) * LATEST_OFFSET_RATIO;

/** 캔버스는 CSS 변수를 모른다 — next/font 가 만든 실제 글꼴 이름을 읽어 온다 */
function resolveFontFamily(): string {
  if (typeof document === 'undefined') return FALLBACK_FONT;

  const family = getComputedStyle(document.body).getPropertyValue(FONT_VARIABLE).trim();

  return family ? `${family}, ${FALLBACK_FONT}` : FALLBACK_FONT;
}

/**
 * 돌에 수순 번호를 그리는 커스텀 레이어.
 *
 * - 최근 수(수순의 마지막 수)는 마지막 수 표식(돌 중심에서 우하단으로 뻗은 삼각형)이 있으므로, 표식과 겹치지 않게
 *   번호를 좌상단에 작게 그린다.
 * - 나머지 수는 돌 가운데에 번호를 그린다.
 * 빌트인 수순 번호(`sequenceHistory` prop)는 Arial 고정이고 최근 수에서 표식에 가리므로 쓰지 않고, 같은 규칙으로 번호를 매겨 앱 글꼴로 그린다.
 * - 번호는 넘겨받은 수순의 첫 수부터 1, 2, 3 … (원본은 첫 수부터, 놓아보기는 분기 첫 수부터)
 * - 같은 자리에 여러 번 둔 경우(따낸 뒤 다시 둔 자리) 가장 마지막 수의 번호만 그린다
 * - 따내진 자리 · 패스는 건너뛴다
 * 색은 돌 프로필의 `sequenceNumberColor` 를 따른다.
 *
 * 수순 표시 설정이 켜졌을 때만 붙인다.
 */
export class SequenceNumberLayer implements BoardRenderLayer {
  readonly playTrigger = 'auto';

  private readonly hasLatestMarker: boolean;
  private sequence: SequenceHistory | null = null;
  private requestRender: (() => void) | null = null;

  /** `hasLatestMarker`: 판에 마지막 수 표식이 있는가. 없으면 최근 수의 번호도 가운데에 그린다 */
  constructor(hasLatestMarker = true) {
    this.hasLatestMarker = hasLatestMarker;
  }

  onAttach({ requestRender }: { requestRender: () => void }): void {
    this.requestRender = requestRender;

    // 글꼴이 늦게 로드되면 대체 글꼴로 그려진 채 남는다 — 로드가 끝나면 한 번 더 그린다
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(() => this.requestRender?.());
    }
  }

  onDetach(): void {
    this.requestRender = null;
  }

  /** 보여 줄 수순이 바뀔 때 호출 */
  setSequence(next: SequenceHistory | null): void {
    this.sequence = next;
    this.requestRender?.();
  }

  render({ ctx, board, metrics, stoneStyleConfig }: RenderContext): void {
    const moves = this.sequence?.moves;

    if (!moves || moves.length === 0) return;

    const fontFamily = resolveFontFamily();
    const latestOffset = latestNumberOffset(metrics.stoneSize);
    // 마지막 수가 패스면 표식이 없으므로 모든 번호를 가운데에 그린다 (패스는 아래 루프에서 건너뛴다)
    const latestIndex = moves.length - 1;
    const numbered = new Set<string>();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 뒤에서부터 훑어야 같은 자리의 마지막 수가 먼저 잡힌다
    for (let index = moves.length - 1; index >= 0; index -= 1) {
      const move = moves[index];

      if (!move || Move.isPass(move)) continue;

      const { y, x } = move;
      const key = `${y},${x}`;
      const stone = board.get({ y, x });

      if (stone === Stone.EMPTY || numbered.has(key)) continue;

      numbered.add(key);

      const label = String(index + 1);
      const isLatest = this.hasLatestMarker && index === latestIndex;
      const fontSize = isLatest
        ? latestNumberFontSize(label, metrics.stoneSize)
        : sequenceNumberFontSize(label, metrics.stoneSize);
      const offset = isLatest ? latestOffset : 0;
      const { x: cx, y: cy } = metrics.toCanvasCoordinate({ y, x });

      ctx.font = `${FONT_WEIGHT} ${fontSize}px ${fontFamily}`;
      ctx.fillStyle = stoneStyleConfig[stone].sequenceNumberColor;
      // textBaseline 'middle' 은 숫자를 살짝 위로 띄운다 — 빌트인과 같이 글자 크기의 5% 내려 광학 중심을 맞춘다
      ctx.fillText(label, cx - offset, cy - offset + fontSize * 0.05);
    }

    ctx.restore();
  }
}
