import { describe, expect, it } from 'vitest';

import { LESSON_REQUEST_LIMITS, parseLessonRequest } from '@/features/lesson-requests/lesson-request';

const INPUT = { kind: 'change', name: '홍길동', phone: '010-1234-5678', lesson: '1월 5일 수업', detail: '' };

describe('parseLessonRequest', () => {
  it('앞뒤 공백을 지우고 전화번호는 숫자만 남긴다', () => {
    expect(parseLessonRequest({ ...INPUT, name: ' 홍길동 ', detail: ' 다음 주\n' })).toEqual({
      ok: true,
      value: { ...INPUT, phone: '01012345678', detail: '다음 주' },
    });
  });

  it('전화번호가 틀리면 따로 알린다', () => {
    expect(parseLessonRequest({ ...INPUT, phone: '1234' })).toEqual({ ok: false, error: 'phone' });
  });

  it.each([
    null,
    'text',
    { ...INPUT, kind: 'other' },
    { ...INPUT, kind: undefined },
    { ...INPUT, name: '  ' },
    { ...INPUT, lesson: '' },
    { ...INPUT, detail: '가'.repeat(LESSON_REQUEST_LIMITS.detail + 1) },
  ])('종류나 필수 항목이 없거나 한도를 넘으면 받지 않는다 (%#)', (input) => {
    expect(parseLessonRequest(input)).toEqual({ ok: false, error: 'invalid' });
  });
});
