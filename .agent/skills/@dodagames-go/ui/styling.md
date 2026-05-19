# Styling

```ts
import {
  // 판 스타일 프리셋
  woodBoardStyleConfig,
  midnightBoardStyleConfig,
  spaceBoardStyleConfig,

  // 돌 스타일 프리셋
  classicStoneStyleConfig,
  NEON_PROFILES,
} from '@dodagames/go'
```

`CanvasBoard`의 외관은 `boardStyleConfig`와 `stoneStyleConfig` 두 가지 설정으로 제어한다.

---

## `BoardStyleConfig` — 판 스타일

```ts
type BoardBgStyle =
  | { type: 'image'; url: string }
  | { type: 'color'; bgColor: string; bgGradient?: string }

type BoardStyleConfig = {
  name: string
  bgStyle: BoardBgStyle       // 배경: 이미지 또는 단색
  borderColor?: string | null // 테두리 색 (null이면 없음)
  gridColor: string           // 격자선 색
  starPointColor: string      // 화점 색
}
```

### 내장 프리셋

| export | 이름 | 배경 |
|--------|------|------|
| `woodBoardStyleConfig` | Wood | 나무 이미지 |
| `midnightBoardStyleConfig` | Midnight Ocean | 어두운 네이비 단색 |
| `spaceBoardStyleConfig` | Space | 우주 테마 |

### 커스텀 판 스타일

```ts
import type { BoardStyleConfig } from '@dodagames/go'

const myBoardStyle: BoardStyleConfig = {
  name: 'My Theme',
  bgStyle: { type: 'color', bgColor: '#1a1a2e' },
  borderColor: '#16213e',
  gridColor: 'rgba(255, 255, 255, 0.3)',
  starPointColor: '#e94560',
}
```

---

## `StoneStyleConfig` — 돌 스타일

```ts
type StoneStyle =
  | { type: 'image'; url: string; opacity?: number }
  | { type: 'color'; color: string; shadow?: string }
  | { type: 'gradient'; css: string; shadow?: string }  // CSS gradient 문자열

type StoneColorProfile = {
  name: string
  stoneStyle: StoneStyle        // 실제 돌 스타일
  stonePreviewStyle: StoneStyle // 호버 미리보기 스타일
  currentMoveMarkColor: string  // 마지막 수 마커 색
  sequenceNumberColor: string   // 수순 번호 색
}

type StoneStyleConfig = {
  BLACK: StoneColorProfile
  WHITE: StoneColorProfile
}
```

### 내장 프리셋

**`classicStoneStyleConfig`** — 흑/백 SVG 이미지 돌

**`NEON_PROFILES`** — 네온 색상 프로파일 모음 (개별 `StoneColorProfile`)

```ts
NEON_PROFILES.BLUE    // 파랑 그라디언트
NEON_PROFILES.RED     // 빨강 그라디언트
NEON_PROFILES.GREEN   // 초록 그라디언트
NEON_PROFILES.PURPLE  // 보라 그라디언트
NEON_PROFILES.ORANGE  // 주황 그라디언트
NEON_PROFILES.WHITE   // 밝은 흰색 그라디언트
NEON_PROFILES.BLACK   // 어두운 검정 그라디언트
```

`NEON_PROFILES`는 `StoneStyleConfig`가 아닌 `StoneColorProfile` 단위다.
`StoneStyleConfig`를 조합해서 만들어야 한다.

```ts
import { NEON_PROFILES } from '@dodagames/go'
import type { StoneStyleConfig } from '@dodagames/go'

const neonStoneConfig: StoneStyleConfig = {
  BLACK: NEON_PROFILES.BLUE,
  WHITE: NEON_PROFILES.WHITE,
}
```

### 커스텀 돌 스타일

```ts
import type { StoneStyleConfig } from '@dodagames/go'

const myStoneConfig: StoneStyleConfig = {
  BLACK: {
    name: 'My Black',
    stoneStyle: {
      type: 'gradient',
      css: 'radial-gradient(circle at 30% 30%, #555, #000)',
      shadow: '0 0 10px rgba(0,0,0,0.8)',
    },
    stonePreviewStyle: { type: 'color', color: 'rgba(0,0,0,0.4)' },
    currentMoveMarkColor: '#ffffff',
    sequenceNumberColor: '#ffffff',
  },
  WHITE: {
    name: 'My White',
    stoneStyle: { type: 'color', color: '#f0f0f0', shadow: '0 2px 4px rgba(0,0,0,0.3)' },
    stonePreviewStyle: { type: 'color', color: 'rgba(240,240,240,0.4)' },
    currentMoveMarkColor: '#0000ff',
    sequenceNumberColor: '#333333',
  },
}
```
