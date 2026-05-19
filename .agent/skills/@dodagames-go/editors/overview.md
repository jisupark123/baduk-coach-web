# Editors 개요

Editor는 `Board` / `SequenceHistory` 조작의 복잡한 내부 로직을 캡슐화하고, 외부(React View)에 간결한 API를 제공하는 **Facade**다.

## Editor 종류

| Editor                    | 용도                                     | 스킬 문서                                                      |
| ------------------------- | ---------------------------------------- | -------------------------------------------------------------- |
| `VariationSequenceEditor` | 기보 탐색 + 놓아보기(분기)               | [variation-sequence-editor.md](./variation-sequence-editor.md) |
| `PlaceModeSequenceEditor` | 일반 착수 (흑백 교대 / 색 고정)          | 작성 예정                                                      |
| `BoardEditor`             | 돌 배치만 (수순 없음, 사활 문제 구성 등) | 작성 예정                                                      |

## React 환경에서의 사용 패턴

Editor 인스턴스는 Mutable 객체다. React 상태와 직접 연결하지 말고, 전용 동기화 훅을 사용한다.

```
Editor 인스턴스 (useMemo로 생성, ref로 보관)
  └─ 전용 훅 (useVariationSequenceEditor 등)
       └─ React 상태 (currentBoard, currentMove, ...)
```

훅이 Editor 메서드 호출 후 `setState`로 React 상태를 동기화한다.
