---
trigger: model_decision
description: when writing test code
---

## 테스트 코드 작성 가이드

### 1. 파일 위치 및 환경

- **파일 위치**: 테스트 파일은 대상 파일과 **같은 경로**에 작성합니다.
  - 예시: `sum.ts` &rarr; `sum.spec.ts`
- **프레임워크**: `vitest`를 사용합니다.

### 2. 네이밍 및 스타일

- **메서드**: `it` 메서드를 사용합니다.
- **테스트 명**: `it` 함수의 설명(description)은 **한글**로 작성합니다.
