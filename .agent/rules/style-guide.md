---
trigger: model_decision
description: when writing React components, UI elements, or styling code
---

# 스타일 가이드 (Style Guide)

- Tailwind CSS를 사용하세요.
- 색상은 `#hex` 하드코딩 대신 가장 가까운 **Tailwind Palette 클래스**(`bg-zinc-950`, `text-blue-500` 등)로 매칭하세요.
- 모든 치수는 arbitrary `[...px]` 대신 **Tailwind 표준 스케일**(`w-4`, `text-sm`, `rounded-xl` 등)을 사용하세요.
- 세부 색상이나 px 수치는 피그마 시안과 1:1로 일치할 필요 없으며, 가장 가까운 표준 스타일로 자연스럽게 치환하세요 (불가피하게 큰 치수만 `px` 사용).
