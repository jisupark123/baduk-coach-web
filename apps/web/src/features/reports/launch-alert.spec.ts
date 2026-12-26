import { describe, expect, it } from 'vitest';

import { normalizePhone } from '@/features/reports/launch-alert';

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
