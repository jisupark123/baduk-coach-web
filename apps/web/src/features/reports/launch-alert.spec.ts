import { describe, expect, it } from 'vitest';

import { buildLaunchAlertMessage, normalizePhone, parseLaunchAlert } from '@/features/reports/launch-alert';

describe('normalizePhone', () => {
  it.each(['01012345678', '010-1234-5678', ' 010 1234 5678 ', '010.1234.5678', '+82 10-1234-5678'])(
    '%s 는 숫자만 남긴다',
    (input) => {
      expect(normalizePhone(input)).toBe('01012345678');
    },
  );

  it.each(['', '02-123-4567', '010-1234', '010-1234-56789', '010-abcd-5678'])('%s 는 받지 않는다', (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});

describe('parseLaunchAlert', () => {
  const input = { phone: '010-1234-5678', planId: 'report', reports: 4, sgf: '(;SZ[9];B[ee])' };

  it('번호를 다듬고 기보는 그대로 둔다', () => {
    expect(parseLaunchAlert(input)).toEqual({ ok: true, value: { ...input, phone: '01012345678' } });
  });

  it.each([
    [{ ...input, phone: '1234' }, 'phone'],
    [{ ...input, sgf: '' }, 'invalid'],
    [{ ...input, sgf: 'hello' }, 'invalid'],
    [{ ...input, reports: '4' }, 'invalid'],
    [null, 'invalid'],
  ])('틀린 값은 이유를 돌려준다 (%#)', (value, error) => {
    expect(parseLaunchAlert(value)).toEqual({ ok: false, error });
  });

  it('알림에 번호와 기보를 담지 않는다', () => {
    const message = buildLaunchAlertMessage(input);

    expect(message).not.toContain('5678');
    expect(message).not.toContain(input.sgf);
  });
});
