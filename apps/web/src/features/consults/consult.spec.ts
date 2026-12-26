import { describe, expect, it } from 'vitest';

import { CONSULT_LIMITS, normalizeConsultPhone, parseConsult } from '@/features/consults/consult';

const INPUT = { name: '홍길동', phone: '010-1234-5678', lesson: '', rank: '', availableTime: '', wish: '' };

describe('normalizeConsultPhone', () => {
  it.each([
    ['010-1234-5678', '01012345678'],
    [' 010 1234 5678 ', '01012345678'],
    ['+82 10-1234-5678', '01012345678'],
    ['+82 (0)10-1234-5678', '01012345678'],
    ['02-123-4567', '021234567'],
    ['(031) 123-4567', '0311234567'],
    ['070-1234-5678', '07012345678'],
  ])('%s 는 숫자만 남긴다', (input, expected) => {
    expect(normalizeConsultPhone(input)).toBe(expected);
  });

  it.each(['', '1234-5678', '010-1234-567', '010-1234-56789', '010-abcd-5678'])('%s 는 받지 않는다', (input) => {
    expect(normalizeConsultPhone(input)).toBeNull();
  });
});

describe('parseConsult', () => {
  it('앞뒤 공백을 지우고 전화번호는 숫자만 남긴다', () => {
    expect(parseConsult({ ...INPUT, name: ' 홍길동 ', wish: ' 포석\n' })).toEqual({
      ok: true,
      value: { ...INPUT, phone: '01012345678', wish: '포석' },
    });
  });

  it('선택 항목이 없으면 빈 문자열로 채운다', () => {
    expect(parseConsult({ name: '홍길동', phone: '01012345678' })).toEqual({
      ok: true,
      value: { ...INPUT, phone: '01012345678' },
    });
  });

  it('전화번호가 틀리면 따로 알린다', () => {
    expect(parseConsult({ ...INPUT, phone: '1234' })).toEqual({ ok: false, error: 'phone' });
  });

  it.each([
    null,
    'text',
    { ...INPUT, name: '  ' },
    { ...INPUT, name: 1 },
    { ...INPUT, wish: '가'.repeat(CONSULT_LIMITS.wish + 1) },
  ])('이름이 없거나 한도를 넘으면 받지 않는다 (%#)', (input) => {
    expect(parseConsult(input)).toEqual({ ok: false, error: 'invalid' });
  });
});
