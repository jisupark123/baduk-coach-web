import {
  EMPTY_CONTENT,
  parseReportContent,
  previewScene,
  type ReportContent,
  type ReportScene,
} from '@/features/reports/content';
import { getSupabase } from '@/shared/lib/supabase/client';

export type Report = {
  id: string;
  title: string;
  playerBlack: string;
  playerWhite: string;
  result: string;
  sgf: string;
  content: ReportContent;
  isPublished: boolean;
};

export type ReportSummary = { id: string; title: string; isPublished: boolean; updatedAt: string };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** 리포트 하나. 관리자가 아니면 공개한 것만 보인다 (RLS) */
export async function getReport(id: string): Promise<Report | null> {
  if (!UUID.test(id)) return null;

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('reports')
    .select('id, title, player_black, player_white, result, sgf, content, is_published')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(`리포트를 읽지 못했습니다: ${error.message}`);
  if (!data) return null;

  return {
    id: data.id,
    title: data.title,
    playerBlack: data.player_black,
    playerWhite: data.player_white,
    result: data.result,
    sgf: data.sgf,
    content: parseReportContent(data.content) ?? EMPTY_CONTENT,
    isPublished: data.is_published,
  };
}

/** 관리 화면의 목록 — 초안까지 모두. 관리자가 아니면 공개한 것만 온다 (RLS) */
export async function getAllReports(): Promise<ReportSummary[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('reports')
    .select('id, title, is_published, updated_at')
    .order('created_at', { ascending: false });

  if (error) throw new Error(`리포트 목록을 읽지 못했습니다: ${error.message}`);

  return data.map(({ id, title, is_published, updated_at }) => ({
    id,
    title,
    isPublished: is_published,
    updatedAt: updated_at,
  }));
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
