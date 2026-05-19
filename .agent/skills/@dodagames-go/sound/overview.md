# Sound

```ts
import {
  SoundProvider,
  SoundContext,
  useSoundContext,
  useSound,
  StoneSoundManager,
  StoneSoundType,
  DEFAULT_ARG_SOUNDS,
  SFX_KEYS,
  COUNTDOWN_10SEC_SOUND,
  START_COUNTDOWN_SOUND,
  START_PLAY_SOUND,
  MIN_LEFT_5_SOUND,
  LAST_PERIOD_SOUND,
  BYOYOMI_LEFT_2_SOUND,
} from '@dodagames/go';
```

Web Audio API 기반 사운드 시스템. 바둑돌 착수음과 게임 효과음(SFX)을 관리한다.
Provider 마운트 시 모든 에셋을 PCM으로 프리로드해 재생 지연을 최소화한다.

---

## 구조

```
SoundProvider          — 최상위. AudioContext 및 버퍼 캐시 관리
  └─ SoundContext      — play / playStone / stopAll / isLoading 제공
       └─ useSound()   — 컴포넌트에서 사용하는 훅
```

---

## `SoundProvider`

앱 최상위에 한 번 배치한다. 하위 트리 전체에 사운드 기능을 제공한다.

```tsx
<SoundProvider
  config?: Partial<StoneSoundConfig>  // 돌 착수음 커스터마이징
  sfx?: SoundMap                      // 효과음 맵 { [key]: SoundSource }
  volume?: number                     // 마스터 볼륨 0.0~1.0 (기본값: 1.0)
  muted?: boolean                     // 전체 음소거 (기본값: false)
>
```

### 기본 설정 예시

```tsx
import { SoundProvider, SFX_KEYS, COUNTDOWN_10SEC_SOUND, START_PLAY_SOUND } from '@dodagames/go';

function App() {
  return (
    <SoundProvider
      sfx={{
        [SFX_KEYS.COUNTDOWN_10SEC]: COUNTDOWN_10SEC_SOUND,
        [SFX_KEYS.START_PLAY]: START_PLAY_SOUND,
      }}
      volume={0.8}
    >
      <GameContainer />
    </SoundProvider>
  );
}
```

---

## `useSound` / `useSoundContext`

`SoundProvider` 하위 컴포넌트에서 사운드를 재생한다.

```ts
const { playStone, play, stopAll, isLoading } = useSound();
// useSoundContext()는 manager도 추가로 반환한다
```

| 함수                                           | 설명                                                  |
| ---------------------------------------------- | ----------------------------------------------------- |
| `playStone(capturedCount: number): () => void` | 따낸 돌 수에 맞는 착수음 재생. 반환값으로 중지 가능   |
| `play(key: string): () => void`                | `sfx`에 등록된 키로 효과음 재생. 반환값으로 중지 가능 |
| `stopAll(): void`                              | AudioContext를 suspend해 모든 소리를 즉시 정지        |
| `isLoading: boolean`                           | 에셋 프리로드 완료 여부                               |

### 사용 예시

```tsx
function GameBoard() {
  const { playStone, play, isLoading } = useSound();

  const handlePlace = (capturedCount: number) => {
    playStone(capturedCount);
  };

  const handleTimeout = () => {
    const stop = play(SFX_KEYS.COUNTDOWN_10SEC);
    setTimeout(stop, 3000); // 3초 후 중지
  };

  if (isLoading) return <div>Loading...</div>;
  // ...
}
```

---

## `StoneSoundManager`

따낸 돌 수에 따라 재생할 착수음을 결정하는 로직 클래스.
`SoundProvider`가 내부적으로 사용하며, `useSoundContext().manager`로도 접근 가능하다.

```ts
class StoneSoundManager {
  constructor(config?: Partial<StoneSoundConfig>);

  getSoundType(capturedCount: number): StoneSoundType;
  // 0개  → 'place'
  // 1~4  → 'captureSmall'
  // 5~9  → 'captureMedium'
  // 10+  → 'captureLarge'

  getSoundAsset(capturedCount: number): string; // 해당 사운드 파일 경로 반환
  getAllAssets(): string[]; // 프리로드용 전체 에셋 경로 목록
}
```

```ts
const StoneSoundType = {
  Place: 'place',
  CaptureSmall: 'captureSmall',
  CaptureMedium: 'captureMedium',
  CaptureLarge: 'captureLarge',
} as const;
```

커스텀 사운드 파일을 사용하려면 `StoneSoundConfig`를 부분적으로 덮어쓴다.

```ts
type StoneSoundConfig = Record<StoneSoundType, string>  // { [type]: 파일경로 }

// 예: 착수음만 교체
<SoundProvider config={{ place: '/my-sounds/stone.webm' }} />
```

`DEFAULT_ARG_SOUNDS`는 라이브러리에 내장된 기본 사운드 설정이다.

---

## 내장 SFX 에셋

라이브러리에 포함된 효과음. `SFX_KEYS`의 상수값을 키로 사용한다.

| 상수                    | `SFX_KEYS` 키       | 내용                  |
| ----------------------- | ------------------- | --------------------- |
| `COUNTDOWN_10SEC_SOUND` | `'COUNTDOWN_10SEC'` | 1~10 카운트다운       |
| `START_COUNTDOWN_SOUND` | `'START_COUNTDOWN'` | "초읽기를 시작합니다" |
| `START_PLAY_SOUND`      | `'START_PLAY'`      | "대국을 시작합니다"   |
| `MIN_LEFT_5_SOUND`      | `'MIN_LEFT_5'`      | "5분 남았습니다"      |
| `LAST_PERIOD_SOUND`     | `'LAST_PERIOD'`     | "마지막입니다"        |
| `BYOYOMI_LEFT_2_SOUND`  | `'BYOYOMI_LEFT_2'`  | "2번 남았습니다"      |

각 상수는 `SoundSource` 타입(`Array<{ src: string; type?: string }>`).
webm(opus)과 mp3 소스가 순서대로 포함되어 있어 브라우저 호환성을 확보한다.

```ts
type SoundSource = Array<{ src: string; type?: string }>;
type SoundMap = Record<string, SoundSource>;
```
