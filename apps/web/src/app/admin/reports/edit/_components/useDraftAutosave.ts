import { useCallback, useEffect, useRef, useState } from 'react';

import { reportResult, settle } from '@/app/admin/reports/_components/errors';
import { publishReport, saveReportDraft } from '@/features/reports/api/actions';
import { getReportDraft } from '@/features/reports/api/queries';
import type { ReportInput } from '@/features/reports/content';

/** 마지막으로 고친 뒤 임시저장까지 기다리는 시간 */
const AUTOSAVE_DELAY_MS = 1_500;
/** 임시저장에 실패한 뒤 다시 시도하기까지 기다리는 시간 */
const RETRY_DELAY_MS = 10_000;

/** 저장을 기다리는 동안도 `saving`이다 — 쓰는 사람이 따로 할 일이 없다 */
export type SaveState = 'saved' | 'saving' | 'failed' | 'conflict';

/**
 * 편집 중인 내용을 자동으로 임시저장한다. 쓰기를 멈췄을 때, 화면을 떠날 때, Cmd/Ctrl+S 를 눌렀을 때 저장한다.
 * 저장과 게시는 한 번에 하나씩 차례로 한다. 다른 곳에서 먼저 저장했으면 멈추고, 덮어쓸지는 사람이 정한다.
 */
export function useDraftAutosave(reportId: string, draft: ReportInput, initialUpdatedAt: string | null) {
  const json = JSON.stringify(draft);
  const [savedJson, setSavedJson] = useState(json);
  const [failureCount, setFailureCount] = useState(0);
  const [isConflicted, setConflicted] = useState(false);
  const isDirty = json !== savedJson;

  const draftRef = useRef(draft);
  // 차례를 기다리던 저장이 렌더를 기다리지 않고 앞 저장의 결과를 보게 한다
  const savedRef = useRef({ json, updatedAt: initialUpdatedAt, failed: false, conflicted: false });
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const enqueue = useCallback(<T>(task: () => Promise<T>): Promise<T> => {
    const next = queueRef.current.then(task);

    queueRef.current = next.catch(() => undefined);

    return next;
  }, []);

  /** 저장이 끝났거나 저장할 것이 없으면 true */
  const persist = useCallback(async (): Promise<boolean> => {
    const saved = savedRef.current;
    const input = draftRef.current;
    const inputJson = JSON.stringify(input);

    if (saved.conflicted) return false;
    if (inputJson === saved.json) return true;

    const result = await settle(saveReportDraft(reportId, input, saved.updatedAt));

    if (result.ok) {
      saved.json = inputJson;
      saved.updatedAt = result.updatedAt;
      saved.failed = false;
      setSavedJson(inputJson);
      setFailureCount(0);

      return true;
    }

    // 실패가 이어지는 동안에는 처음 한 번만 알린다. 그 뒤로는 상태 표시가 보여 준다
    if (!saved.failed || result.error === 'conflict') reportResult(result);

    saved.failed = true;
    setFailureCount((count) => count + 1);

    if (result.error === 'conflict') {
      saved.conflicted = true;
      setConflicted(true);
    }

    return false;
  }, [reportId]);

  const save = useCallback(() => enqueue(persist), [enqueue, persist]);

  /** 다른 곳에서 저장한 내용을 지금 내용으로 덮어쓴다. 그 사이 또 저장됐으면 다시 충돌로 끝난다 */
  const overwrite = () =>
    enqueue(async () => {
      const latest = await settle(getReportDraft(reportId).then((current) => ({ ok: true as const, current })));

      if (!latest.ok) return reportResult(latest);

      const saved = savedRef.current;

      saved.updatedAt = latest.current?.updatedAt ?? null;
      // 화면의 내용이 예전에 저장한 것과 같아도 다시 쓰게 한다
      saved.json = '';
      setSavedJson('');
      saved.conflicted = false;

      const isSaved = await persist();

      if (!saved.conflicted) setConflicted(false);

      return isSaved;
    });

  /** 남은 변경을 저장하고 게시한다. 저장하지 못했으면 null (이유는 저장이 알렸다) */
  const publish = () =>
    enqueue(async () => {
      // 이어지던 실패도 다시 알린다 — 버튼을 눌렀는데 아무 반응이 없어 보이지 않게
      savedRef.current.failed = false;

      if (!(await persist())) return null;

      const result = await settle(publishReport(reportId, savedRef.current.updatedAt));

      if (!result.ok && result.error === 'conflict') {
        savedRef.current.conflicted = true;
        setConflicted(true);
      }

      return result;
    });

  useEffect(() => {
    if (!isDirty || isConflicted) return;

    const timer = setTimeout(() => void save(), failureCount > 0 ? RETRY_DELAY_MS : AUTOSAVE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [json, isDirty, isConflicted, failureCount, save]);

  // 화면을 떠나면 기다리던 변경을 바로 저장한다
  useEffect(() => () => void save(), [save]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's') return;

      event.preventDefault();
      void save();
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [save]);

  useEffect(() => {
    if (!isDirty) return;

    const warn = (event: BeforeUnloadEvent) => event.preventDefault();

    window.addEventListener('beforeunload', warn);

    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const saveState: SaveState = isConflicted ? 'conflict' : !isDirty ? 'saved' : failureCount > 0 ? 'failed' : 'saving';

  return { saveState, isDirty, overwrite, publish };
}
