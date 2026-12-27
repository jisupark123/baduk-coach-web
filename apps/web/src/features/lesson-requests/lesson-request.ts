import { normalizeConsultPhone } from '@/features/consults/consult';

/** 요청의 종류. DB 의 kind CHECK 와 맞춘다 (lesson_requests) */
export const LESSON_REQUEST_KINDS = [
  { value: 'change', label: '일정 변경' },
  { value: 'cancel', label: '수업 취소' },
  { value: 'refund', label: '환불' },
] as const;

export type LessonRequestKind = (typeof LESSON_REQUEST_KINDS)[number]['value'];

/** 글자 수 한도. DB 의 CHECK 와 맞춘다 (lesson_requests) */
export const LESSON_REQUEST_LIMITS = { name: 50, lesson: 200, detail: 1000 } as const;

export type LessonRequestInput = {
  kind: LessonRequestKind;
  name: string;
  phone: string;
  lesson: string;
  detail: string;
};

type ParseResult = { ok: true; value: LessonRequestInput } | { ok: false; error: 'phone' | 'invalid' };

export const kindLabel = (kind: string) => LESSON_REQUEST_KINDS.find(({ value }) => value === kind)?.label ?? kind;

/** 요청 내용을 다듬고 확인한다. 서버 액션의 인자는 밖에서 온 값이라 타입을 믿지 않는다 */
export function parseLessonRequest(input: unknown): ParseResult {
  if (typeof input !== 'object' || input === null) return { ok: false, error: 'invalid' };

  const source = input as Record<string, unknown>;
  const read = (key: keyof LessonRequestInput) => (typeof source[key] === 'string' ? source[key].trim() : '');
  const kind = LESSON_REQUEST_KINDS.find(({ value }) => value === source.kind)?.value;
  const texts = { name: read('name'), lesson: read('lesson'), detail: read('detail') };
  const limits = Object.entries(LESSON_REQUEST_LIMITS) as [keyof typeof LESSON_REQUEST_LIMITS, number][];

  if (!kind || !texts.name || !texts.lesson || limits.some(([key, max]) => texts[key].length > max)) {
    return { ok: false, error: 'invalid' };
  }

  const phone = normalizeConsultPhone(read('phone'));

  return phone ? { ok: true, value: { kind, phone, ...texts } } : { ok: false, error: 'phone' };
}
