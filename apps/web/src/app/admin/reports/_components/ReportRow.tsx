'use client';

import { useTransition } from 'react';
import Link from 'next/link';

import { DeleteDialog } from '@/app/admin/_components/DeleteDialog';
import { reportResult, settle } from '@/app/admin/reports/_components/errors';
import { deleteReport, publishReport, unpublishReport } from '@/features/reports/api/actions';
import type { ReportSummary } from '@/features/reports/api/queries';
import { Button } from '@/shared/components/ui/button';
import { Switch } from '@/shared/components/ui/switch';
import { reportEditPath, reportPath } from '@/shared/utils/paths';

/** 목록의 한 줄 — 공개 여부를 바꾸고, 고치고, 지운다 */
export function ReportRow({ report, updatedLabel }: { report: ReportSummary; updatedLabel: string }) {
  const { id, title, isPublished, hasUnpublishedChanges } = report;
  const [isPending, startTransition] = useTransition();

  const togglePublished = (next: boolean) => {
    startTransition(async () => {
      reportResult(next ? await settle(publishReport(id)) : await settle(unpublishReport(id)));
    });
  };

  return (
    <li
      data-testid={`report-row-${id}`}
      className='flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-stone-200 bg-white p-5'
    >
      <div className='min-w-0 flex-1 basis-60'>
        <Link href={reportEditPath(id)} className='font-bold wrap-break-word hover:underline'>
          {title}
        </Link>
        <p className='mt-1 text-sm text-stone-600'>
          {updatedLabel} 수정
          {hasUnpublishedChanges && ' · 게시하지 않은 변경이 있어요'}
        </p>
      </div>

      <label className='flex items-center gap-2 text-sm font-medium'>
        <Switch
          checked={isPublished}
          disabled={isPending}
          onCheckedChange={togglePublished}
          aria-label={`${title} 홈에 공개`}
          className='data-[state=checked]:bg-primary'
        />
        {isPublished ? '공개' : '초안'}
      </label>

      <div className='flex items-center gap-2'>
        <Button asChild variant='outline' size='sm'>
          <Link href={reportPath(id)}>보기</Link>
        </Button>
        <Button asChild variant='outline' size='sm'>
          <Link href={reportEditPath(id)}>수정</Link>
        </Button>

        <DeleteDialog
          label={`${title} 삭제`}
          title='리포트를 삭제할까요?'
          description={`“${title}”을 삭제하면 되돌릴 수 없어요.`}
          onDelete={async () => reportResult(await settle(deleteReport(id)))}
        />
      </div>
    </li>
  );
}
