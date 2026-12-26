/** 글자 수 한도. DB 의 CHECK 와 맞춘다 (consult_requests) */
export const CONSULT_LIMITS = { name: 50, lesson: 50, rank: 100, availableTime: 200, wish: 1000 } as const;

// DB 의 phone CHECK 와 맞춘다 (consult_requests)
const PHONE = /^(010\d{8}|01[16789]\d{7,8}|0[2-8]\d{7,9})$/;

export type ConsultInput = {
  name: string;
  phone: string;
  lesson: string;
  rank: string;
  availableTime: string;
  wish: string;
};

/** 전화를 걸 수 있는 번호면 숫자만 남겨 돌려주고, 아니면 null. 문자를 보내지 않으므로 유선 번호도 받는다 */
export function normalizeConsultPhone(input: string) {
  const digits = input.replace(/[\s().-]/g, '').replace(/^\+820?/, '0');

  return PHONE.test(digits) ? digits : null;
}

type ParseResult = { ok: true; value: ConsultInput } | { ok: false; error: 'phone' | 'invalid' };

/** 신청 내용을 다듬고 확인한다. 서버 액션의 인자는 밖에서 온 값이라 타입을 믿지 않는다 */
export function parseConsult(input: unknown): ParseResult {
  if (typeof input !== 'object' || input === null) return { ok: false, error: 'invalid' };

  const source = input as Record<string, unknown>;
  const read = (key: keyof ConsultInput) => (typeof source[key] === 'string' ? source[key].trim() : '');
  const value: ConsultInput = {
    name: read('name'),
    phone: read('phone'),
    lesson: read('lesson'),
    rank: read('rank'),
    availableTime: read('availableTime'),
    wish: read('wish'),
  };
  const limits = Object.entries(CONSULT_LIMITS) as [keyof typeof CONSULT_LIMITS, number][];

  if (!value.name || limits.some(([key, max]) => value[key].length > max)) return { ok: false, error: 'invalid' };

  const phone = normalizeConsultPhone(value.phone);

  return phone ? { ok: true, value: { ...value, phone } } : { ok: false, error: 'phone' };
}
