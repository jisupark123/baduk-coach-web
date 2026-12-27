'use client';

import { toast } from 'sonner';

import { DeleteDialog } from '@/app/admin/_components/DeleteDialog';
import { deleteLessonRequest } from '@/features/lesson-requests/api/actions';
import type { LessonRequest } from '@/features/lesson-requests/api/queries';
import { kindLabel } from '@/features/lesson-requests/lesson-request';

/** 변경·취소·환불 요청 하나. 전화번호를 누르면 전화를 건다 */
export function LessonRequestRow({ request, createdLabel }: { request: LessonRequest; createdLabel: string }) {
  const { id, kind, name, phone, lesson, detail } = request;

  const remove = async () => {
    const isDeleted = await deleteLessonRequest(id).then(
      ({ ok }) => ok,
      () => false,
    );

    if (!isDeleted) toast.error('요청을 삭제하지 못했어요. 잠시 뒤에 다시 해 주세요.');

    return isDeleted;
  };

  return (
    <li
      data-testid='lesson-request-row'
      className='flex items-start gap-4 rounded-xl border border-stone-200 bg-white p-5'
    >
      <div className='min-w-0 flex-1'>
        <p className='flex flex-wrap gap-x-3 font-bold wrap-break-word'>
          <span>{kindLabel(kind)}</span>
          {name}
          <a href={`tel:${phone}`} className='text-emerald-800 underline underline-offset-4'>
            {phone}
          </a>
        </p>
        <p className='mt-1 text-sm text-stone-600'>{createdLabel} 요청</p>

        <dl className='mt-4 flex flex-col gap-3'>
          <div>
            <dt className='text-sm text-stone-600'>수업</dt>
            <dd className='wrap-break-word'>{lesson}</dd>
          </div>
          {detail && (
            <div>
              <dt className='text-sm text-stone-600'>희망 일시나 사유</dt>
              <dd className='wrap-break-word whitespace-pre-line'>{detail}</dd>
            </div>
          )}
        </dl>
      </div>

      <DeleteDialog
        label={`${name} 요청 삭제`}
        title='요청을 삭제할까요?'
        description='되돌릴 수 없어요. 취소와 환불 요청은 5년 동안 보관해야 하니, 장난으로 들어온 요청만 지워 주세요.'
        onDelete={remove}
      />
    </li>
  );
}
