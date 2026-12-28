import { getReportDraft, getReportForEdit } from '@/features/reports/api/queries';
import {
  isSameInput,
  LIMITS,
  missingForPublish,
  parseReportContent,
  type ReportInput,
  toReportInput,
} from '@/features/reports/content';
import { queryClient } from '@/shared/lib/query-client';
import { getSupabase } from '@/shared/lib/supabase/client';

/**
 * 리포트 쓰기. 누가 쓸 수 있는지는 RLS("관리자 리포트 관리")가 판정한다.
 * RLS 에 막힌 UPDATE · DELETE 는 오류 없이 0행이 되므로 바뀐 행을 돌려받아 확인한다.
 */

type ReportInfo = Omit<ReportInput, 'content'>;

/** `conflict`는 다른 탭이나 다른 관리자가 먼저 저장한 것이다 */
export type Failure = { ok: false; error: 'invalid' | 'incomplete' | 'conflict' | 'failed'; missing?: string[] };
type Result = { ok: true } | Failure;

const FAILED: Failure = { ok: false, error: 'failed' };
/** PostgREST 오류 코드 — 임시저장을 처음 만드는 사이 다른 곳에서 먼저 만들었다 */
const UNIQUE_VIOLATION = '23505';

const CONFLICT: Failure = { ok: false, error: 'conflict' };

/** DB 컬럼으로 바꾼다. 받을 수 없는 값이면 null. 쓰는 중에는 제목이 비어 있을 수 있어, 필요한 곳에서 따로 본다 */
function toInfoRow(info: ReportInfo) {
  const { title, playerBlack, playerWhite, result } = info;

  const row = {
    title: title.trim(),
    player_black: playerBlack.trim(),
    player_white: playerWhite.trim(),
    result: result.trim(),
  };

  if (row.title.length > LIMITS.title) return null;
  if ([row.player_black, row.player_white, row.result].some((value) => value.length > LIMITS.player)) return null;

  return row;
}

/** 홈의 견본, 리포트 화면, 관리 목록을 다시 읽는다 */
const refreshReports = () => queryClient.invalidateQueries({ queryKey: ['reports'] });

/** 기보로 초안을 만든다. SGF 는 수순만 남긴 것을 받는다 (`cleanSgf`) */
export async function createReport(
  info: ReportInfo,
  sgf: string,
): Promise<{ ok: true; id: string } | { ok: false; error: Failure['error'] }> {
  const row = toInfoRow(info);

  if (!row?.title) return { ok: false, error: 'invalid' };

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('reports')
    .insert({ ...row, sgf })
    .select('id')
    .single();

  if (error) return { ok: false, error: 'failed' };

  await refreshReports();

  return { ok: true, id: data.id };
}

/**
 * 임시저장. 공개본은 바꾸지 않는다. `expectedUpdatedAt`은 마지막으로 읽거나 저장한 임시저장의 시각이고, 없었으면 null 이다.
 * 그 사이 다른 곳에서 저장했으면 덮어쓰지 않고 `conflict`를 돌려준다.
 */
export async function saveReportDraft(
  id: string,
  input: ReportInput,
  expectedUpdatedAt: string | null,
): Promise<{ ok: true; updatedAt: string } | Failure> {
  const info = toInfoRow(input);
  const content = parseReportContent(input.content);

  if (!info || !content) return { ok: false, error: 'invalid' };

  const drafts = getSupabase().from('report_drafts');
  const row = { ...info, content, updated_at: new Date().toISOString() };
  const { data, error } = await (
    expectedUpdatedAt === null
      ? drafts.insert({ ...row, report_id: id })
      : drafts.update(row).eq('report_id', id).eq('updated_at', expectedUpdatedAt)
  )
    .select('updated_at')
    .maybeSingle();

  if (error && error.code !== UNIQUE_VIOLATION) return FAILED;

  if (!data) {
    const latest = await getReportDraft(id);

    // 지워졌거나 권한이 없다
    if (!latest) return FAILED;
    // 저장은 됐는데 응답만 받지 못하고 다시 보낸 경우는 충돌이 아니다
    if (!isSameInput(latest.input, input)) return CONFLICT;

    return { ok: true, updatedAt: latest.updatedAt };
  }

  await refreshReports();

  return { ok: true, updatedAt: data.updated_at };
}

/**
 * 임시저장한 내용을 공개본으로 옮기고 홈에 공개한다. 게시한 내용을 돌려준다.
 * 편집 화면은 자기가 아는 임시저장의 시각을 넘긴다 — 다른 곳에서 바꾼 내용을 보지 못한 채 게시하지 않게.
 */
export async function publishReport(
  id: string,
  expectedUpdatedAt?: string | null,
): Promise<{ ok: true; published: ReportInput } | Failure> {
  const current = await getReportForEdit(id);

  if (!current) return FAILED;

  const updatedAt = current.draft?.updatedAt ?? null;
  const input = current.draft?.input ?? toReportInput(current.report);

  if (expectedUpdatedAt !== undefined && expectedUpdatedAt !== updatedAt) return CONFLICT;

  const missing = [...(input.title.trim() ? [] : ['제목']), ...missingForPublish(input.content)];

  if (missing.length > 0) return { ok: false, error: 'incomplete', missing };

  const { data, error } = await getSupabase().rpc('publish_report', {
    p_report_id: id,
    ...(updatedAt !== null && { p_draft_updated_at: updatedAt }),
  });

  if (error) return FAILED;
  if (!data) return CONFLICT;

  await refreshReports();

  return { ok: true, published: input };
}

/** 홈에서 내린다. 공개본과 임시저장은 그대로 남는다 */
export async function unpublishReport(id: string): Promise<Result> {
  const { data, error } = await getSupabase()
    .from('reports')
    .update({ is_published: false })
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error || !data) return FAILED;

  await refreshReports();

  return { ok: true };
}

export async function deleteReport(id: string): Promise<Result> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('reports').delete().eq('id', id).select('id').maybeSingle();

  if (error || !data) return FAILED;

  await refreshReports();

  return { ok: true };
}
