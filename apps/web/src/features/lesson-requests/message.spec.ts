import { describe, expect, it } from 'vitest';

import { buildLessonRequestMessage } from '@/features/lesson-requests/message';

const LINK = 'https://example.test/admin/lesson-requests';

describe('buildLessonRequestMessage', () => {
  it('어떤 수업인지와 링크를 담는다', () => {
    const message = buildLessonRequestMessage({ kind: 'refund', lesson: '1월 5일 수업', hasDetail: true }, LINK);

    expect(message).toContain('1월 5일 수업');
    expect(message).toContain(`<${LINK}|`);
  });

  it('방문자가 적은 값이 링크나 전체 호출이 되지 않는다', () => {
    const message = buildLessonRequestMessage(
      { kind: 'change', lesson: '<!channel> <https://evil.test|보기>', hasDetail: false },
      null,
    );

    expect(message).not.toMatch(/[<>]/);
  });
});
