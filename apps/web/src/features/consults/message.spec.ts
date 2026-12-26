import { describe, expect, it } from 'vitest';

import { buildConsultMessage } from '@/features/consults/message';

const SUMMARY = { lesson: '복기 레슨', rank: '타이젬 3단', availableTime: '평일 저녁', wish: '중반 전투' };
const LINK = 'https://example.test/admin/consults';

describe('buildConsultMessage', () => {
  it('신청 내용과 링크를 담는다', () => {
    const message = buildConsultMessage(SUMMARY, LINK);

    for (const value of Object.values(SUMMARY)) expect(message).toContain(value);
    expect(message).toContain(`<${LINK}|`);
  });

  it('방문자가 적은 값이 링크나 전체 호출이 되지 않는다', () => {
    const message = buildConsultMessage({ ...SUMMARY, wish: '<!channel> <https://evil.test|보기> &' }, null);

    expect(message).not.toMatch(/[<>]/);
    expect(message).toContain('&lt;!channel&gt;');
    expect(message).toContain('&amp;');
  });
});
