import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import type { WireAnalyticsEvent } from '@/features/analytics/analytics.type';
import { startPageView } from '@/features/analytics/page-view';
import { MAX_QUEUE, readQueue } from '@/features/analytics/queue';
import { FLUSH_DELAY_MS, startAnalyticsSync } from '@/features/analytics/sync';
import { track } from '@/features/analytics/track';
import { markInternal } from '@/features/analytics/visit';

let fetchMock: Mock<(url: string, init: RequestInit) => Promise<Response>>;
let stop: () => void;

const respond = (status: number) => fetchMock.mockImplementation(async () => new Response(null, { status }));
const batches = () =>
  fetchMock.mock.calls.map(
    ([, init]) => (JSON.parse(String(init.body)) as { p_events: WireAnalyticsEvent[] }).p_events,
  );
const trackFaq = (id = 'x') => track({ kind: 'faq_opened', props: { faq_id: id } });
const passDelay = () => vi.advanceTimersByTimeAsync(FLUSH_DELAY_MS);

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  localStorage.clear();
  window.matchMedia = vi.fn(() => ({ matches: false }) as MediaQueryList);
  fetchMock = vi.fn();
  respond(204);
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  stop = startAnalyticsSync();
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('전송', () => {
  it('모았다가 한 번에 보내고 큐를 비운다', async () => {
    trackFaq('a');
    trackFaq('b');
    expect(fetchMock).not.toHaveBeenCalled();
    await passDelay();

    expect(batches().map((batch) => batch.length)).toEqual([2]);
    expect(readQueue()).toEqual([]);
  });

  it('기록한 뒤에 관리자로 밝혀져도 관리자의 기록으로 보낸다', async () => {
    trackFaq();
    markInternal();
    await passDelay();

    expect(
      batches()
        .flat()
        .map((event) => event.is_internal),
    ).toEqual([true]);
  });

  it('50건씩 나눠 보낸다', async () => {
    for (let i = 0; i < 60; i += 1) trackFaq();
    await passDelay();

    expect(batches().map((batch) => batch.length)).toEqual([50, 10]);
  });

  it.each([500, 429])('HTTP %i 이면 남겨 두고, 다음에 같은 id 로 다시 보낸다', async (status) => {
    respond(status);
    trackFaq();
    await passDelay();
    expect(readQueue()).toHaveLength(1);

    respond(204);
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);

    const [first, second] = batches();

    expect(second).toEqual(first);
    expect(readQueue()).toEqual([]);
  });

  it('거절된 묶음은 버려 뒤의 기록을 막지 않는다', async () => {
    respond(400);
    trackFaq();
    await passDelay();

    expect(readQueue()).toEqual([]);
  });

  it('보내는 동안 쌓인 기록을 잃지 않는다', async () => {
    fetchMock.mockImplementationOnce(async () => {
      trackFaq('during');

      return new Response(null, { status: 204 });
    });
    trackFaq('before');
    await passDelay();

    expect(
      batches()
        .flat()
        .map(({ props }) => props),
    ).toEqual([{ faq_id: 'before' }, { faq_id: 'during' }]);
  });

  it('화면을 떠날 때 떠난 기록까지 바로 보낸다', () => {
    const leave = startPageView('/');

    window.dispatchEvent(new Event('pagehide'));

    expect(batches()[0].map(({ kind }) => kind)).toEqual(['page_viewed', 'page_left']);
    leave();
    // 이미 떠난 화면을 다시 세지 않는다
    expect(readQueue().filter(({ kind }) => kind === 'page_left')).toHaveLength(1);
  });
});

describe('큐', () => {
  it('상한을 넘으면 오래된 것부터 버린다', () => {
    trackFaq('oldest');
    for (let i = 0; i < MAX_QUEUE; i += 1) trackFaq();

    expect(readQueue()).toHaveLength(MAX_QUEUE);
    expect(readQueue()[0].props).toEqual({ faq_id: 'x' });
  });

  it('저장소를 쓸 수 없어도 던지지 않고 보낸다', async () => {
    const denied = () => {
      throw new DOMException('denied', 'SecurityError');
    };

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(denied);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(denied);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(denied);
    trackFaq();
    await passDelay();

    expect(batches().map((batch) => batch.length)).toEqual([1]);
  });
});
