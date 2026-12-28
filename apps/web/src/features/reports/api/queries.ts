import {
  EMPTY_CONTENT,
  isSameInput,
  parseReportContent,
  previewScene,
  type ReportInput,
  type ReportScene,
} from '@/features/reports/content';
import { getSupabase } from '@/shared/lib/supabase/client';

export type Report = ReportInput & { id: string; sgf: string; isPublished: boolean };

/** 임시저장한 내용. `updatedAt`은 다른 곳에서 먼저 저장했는지 가리는 값이라 DB 가 준 문자열 그대로 둔다 */
export type ReportDraft = { input: ReportInput; updatedAt: string };

export type ReportSummary = {
  id: string;
  title: string;
  isPublished: boolean;
  /** 공개 중인데 아직 게시하지 않은 임시저장이 있다 */
  hasUnpublishedChanges: boolean;
  updatedAt: string;
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type InputRow = { title: string; player_black: string; player_white: string; result: string; content: unknown };

const INPUT_COLUMNS = 'title, player_black, player_white, result, content';

const fromInputRow = (row: InputRow): ReportInput => ({
  title: row.title,
  playerBlack: row.player_black,
  playerWhite: row.player_white,
  result: row.result,
  content: parseReportContent(row.content) ?? EMPTY_CONTENT,
});

/** 임시저장. 고친 적이 없거나 관리자가 아니면 null (RLS) */
export async function getReportDraft(id: string): Promise<ReportDraft | null> {
  const { data, error } = await getSupabase()
    .from('report_drafts')
    .select(`${INPUT_COLUMNS}, updated_at`)
    .eq('report_id', id)
    .maybeSingle();

  if (error) throw new Error(`임시저장을 읽지 못했습니다: ${error.message}`);

  return data && { input: fromInputRow(data), updatedAt: data.updated_at };
}

/** 리포트 하나와 그 임시저장. `report`는 마지막으로 게시한 내용이다. 관리 화면에서만 쓴다 */
export async function getReportForEdit(id: string): Promise<{ report: Report; draft: ReportDraft | null } | null> {
  if (!UUID.test(id)) return null;

  const { data, error } = await getSupabase()
    .from('reports')
    .select(`id, sgf, is_published, ${INPUT_COLUMNS}, report_drafts(${INPUT_COLUMNS}, updated_at)`)
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(`리포트를 읽지 못했습니다: ${error.message}`);
  if (!data) return null;

  const draft = data.report_drafts;

  return {
    report: { id: data.id, sgf: data.sgf, isPublished: data.is_published, ...fromInputRow(data) },
    draft: draft && { input: fromInputRow(draft), updatedAt: draft.updated_at },
  };
}

/** 리포트 하나. 관리자가 아니면 공개한 것만 보인다 (RLS). 공개 전이면 임시저장한 내용을 보여 준다 */
export async function getReport(id: string): Promise<Report | null> {
  if (!UUID.test(id)) return null;

  const { data, error } = await getSupabase()
    .from('reports')
    .select(`id, sgf, is_published, ${INPUT_COLUMNS}`)
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(`리포트를 읽지 못했습니다: ${error.message}`);
  if (!data) return null;

  const report = { id: data.id, sgf: data.sgf, isPublished: data.is_published, ...fromInputRow(data) };

  // 공개하지 않은 행은 관리자에게만 온다. 방문자는 임시저장을 읽을 권한이 없으므로 여기서만 읽는다
  return report.isPublished ? report : { ...report, ...(await getReportDraft(id))?.input };
}

/** 관리 화면의 목록 — 초안까지 모두 */
export async function getAllReports(): Promise<ReportSummary[]> {
  const { data, error } = await getSupabase()
    .from('reports')
    .select(`id, is_published, updated_at, ${INPUT_COLUMNS}, report_drafts(${INPUT_COLUMNS}, updated_at)`)
    .order('created_at', { ascending: false });

  if (error) throw new Error(`리포트 목록을 읽지 못했습니다: ${error.message}`);

  return data.map((row) => {
    const draft = row.report_drafts;

    return {
      id: row.id,
      title: draft?.title || row.title,
      isPublished: row.is_published,
      hasUnpublishedChanges: row.is_published && !!draft && !isSameInput(fromInputRow(draft), fromInputRow(row)),
      updatedAt: draft?.updated_at ?? row.updated_at,
    };
  });
}

/** 홈에서 미리 보는 견본. 장면은 하나만 담는다 */
export type ReportSample = { id: string; title: string; sgf: string; scene: ReportScene };

/** 홈에 보여 줄 견본. 읽지 못해도 홈은 떠야 하므로 빈 목록으로 본다 */
export async function getPublishedReports(): Promise<ReportSample[]> {
  const supabase = getSupabase();
  const { data } = await supabase
    .from('reports')
    .select('id, title, sgf, content')
    .eq('is_published', true)
    .order('created_at', { ascending: true });

  return (data ?? []).flatMap(({ id, title, sgf, content }) => {
    const scene = previewScene(parseReportContent(content) ?? EMPTY_CONTENT);

    return scene ? [{ id, title, sgf, scene }] : [];
  });
}
