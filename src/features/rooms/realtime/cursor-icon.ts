/**
 * 커서 아이콘 — lucide `MousePointer2` 와 같은 모양.
 * 다른 참가자의 커서(`CursorOverlay`)는 lucide 컴포넌트로, 내 커서는 이 경로로 만든 CSS `cursor` 이미지로 그린다.
 */
const MOUSE_POINTER_PATH =
  'M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z';

/** 커서 아이콘 크기(px) — 내 커서 · 다른 참가자 커서가 같은 값을 쓴다 */
export const POINTER_SIZE = 20;
/**
 * 아이콘 왼쪽 위에서 화살표 끝까지의 거리(px). 화살표 끝은 24 격자의 약 (4.14, 4.14) — 20px 에서 약 3.45px 이다.
 * 내 커서는 이 점을 클릭 지점(hotspot)으로, 다른 참가자 커서는 이만큼 당겨 그려 화살표 끝을 좌표에 맞춘다.
 * 두 쪽이 같은 정수 값을 써야 내 화면과 상대 화면의 화살표 끝이 같은 자리에 온다 (CSS hotspot 은 정수로 반올림된다)
 */
export const POINTER_TIP = Math.round((4.14 * POINTER_SIZE) / 24);

/**
 * 참가자 색으로 칠한 커서의 CSS `cursor` 값.
 * OS 커서 자체를 바꾸므로 지연 없이 마우스를 따라간다. 이미지를 못 그리는 환경에서는 기본 화살표로 떨어진다.
 */
export function coloredPointerCursor(color: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${POINTER_SIZE}" height="${POINTER_SIZE}" viewBox="0 0 24 24">` +
    `<path d="${MOUSE_POINTER_PATH}" fill="${color}" stroke="white" stroke-width="1" stroke-linejoin="round"/></svg>`;

  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${POINTER_TIP} ${POINTER_TIP}, default`;
}
