import { LIMITS, missingForPublish, parseReportContent, type ReportContent } from '@/features/reports/content';
import { queryClient } from '@/shared/lib/query-client';
import { getSupabase } from '@/shared/lib/supabase/client';

/**
 * 리포트 쓰기. 누가 쓸 수 있는지는 RLS("관리자 리포트 관리")가 판정한다.
 * RLS 에 막힌 UPDATE · DELETE 는 오류 없이 0행이 되므로 바뀐 행을 돌려받아 확인한다.
 */

type ReportInfo = { title: string; playerBlack: string; playerWhite: string; result: string };
export type ReportInput = ReportInfo & { content: ReportContent };

type Failure = { ok: false; error: 'invalid' | 'incomplete' | 'failed'; missing?: string[] };
type Result = { ok: true } | Failure;

const FAILED: Failure = { ok: false, error: 'failed' };

/** DB 컬럼으로 바꾼다. 받을 수 없는 값이면 null */
function toInfoRow(info: ReportInfo) {
  const { title, playerBlack, playerWhite, result } = info;

  const row = {
    title: title.trim(),
    player_black: playerBlack.trim(),
    player_white: playerWhite.trim(),
    result: result.trim(),
  };

  if (!row.title || row.title.length > LIMITS.title) return null;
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

  if (!row) return { ok: false, error: 'invalid' };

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

export async function saveReport(id: string, input: ReportInput): Promise<Result> {
  const row = toInfoRow(input);
  const content = parseReportContent(input.content);

  if (!row || !content) return { ok: false, error: 'invalid' };

  const supabase = getSupabase();
  const missing = missingForPublish(content);

  let query = supabase
    .from('reports')
    .update({ ...row, content, updated_at: new Date().toISOString() })
    .eq('id', id);

  // 덜 채운 본문은 초안일 때만 저장한다 — 방문자가 보는 리포트가 비지 않게
  if (missing.length > 0) query = query.eq('is_published', false);

  const { data, error } = await query.select('id').maybeSingle();

  if (error) return FAILED;
  if (!data) return missing.length > 0 ? { ok: false, error: 'incomplete', missing } : FAILED;

  await refreshReports();

  return { ok: true };
}

export async function setReportPublished(id: string, isPublished: boolean): Promise<Result> {
  const supabase = getSupabase();

  if (isPublished) {
    const { data } = await supabase.from('reports').select('content').eq('id', id).maybeSingle();
    const content = parseReportContent(data?.content);

    if (!content) return FAILED;

    const missing = missingForPublish(content);

    if (missing.length > 0) return { ok: false, error: 'incomplete', missing };
  }

  const { data, error } = await supabase
    .from('reports')
    .update({ is_published: isPublished })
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
