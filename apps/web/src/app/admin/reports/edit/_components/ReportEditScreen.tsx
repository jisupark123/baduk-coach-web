'use client';

import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';

import { ReportEditor } from '@/app/admin/reports/edit/_components/ReportEditor';
import NotFound from '@/app/not-found';
import { getReportForEdit } from '@/features/reports/api/queries';
import { throwWithoutData } from '@/shared/lib/query-client';

export function ReportEditScreen() {
  const id = useSearchParams().get('id') ?? '';
  const { data } = useQuery({
    queryKey: ['report-edit', id],
    queryFn: () => getReportForEdit(id),
    // 편집기는 처음 읽은 내용에서 시작한다. 지난번에 읽어 둔 옛 내용으로 시작하지 않게 떠나면 바로 버린다
    staleTime: Infinity,
    gcTime: 0,
    throwOnError: throwWithoutData,
  });

  if (data === undefined) return null;
  if (data === null) return <NotFound />;

  return <ReportEditor key={data.report.id} {...data} />;
}
