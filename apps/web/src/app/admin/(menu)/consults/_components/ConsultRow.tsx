'use client';

import { toast } from 'sonner';

import { DeleteDialog } from '@/app/admin/_components/DeleteDialog';
import { deleteConsult } from '@/features/consults/api/actions';
import type { Consult } from '@/features/consults/api/queries';

/** 상담 신청 하나. 전화번호를 누르면 전화를 건다 */
export function ConsultRow({ consult, createdLabel }: { consult: Consult; createdLabel: string }) {
  const { id, name, phone, lesson, rank, availableTime, wish } = consult;
  const details = [
    { label: '관심 있는 수업', value: lesson || '아직 정하지 않았어요' },
    { label: '지금 기력', value: rank },
    { label: '수업 가능한 시간', value: availableTime },
    { label: '배우고 싶은 것', value: wish },
  ].filter(({ value }) => value);

  const remove = async () => {
    const isDeleted = await deleteConsult(id).then(
      ({ ok }) => ok,
      () => false,
    );

    if (!isDeleted) toast.error('신청을 삭제하지 못했어요. 잠시 뒤에 다시 해 주세요.');

    return isDeleted;
  };

  return (
    <li data-testid='consult-row' className='flex items-start gap-4 rounded-xl border border-stone-200 bg-white p-5'>
      <div className='min-w-0 flex-1'>
        <p className='flex flex-wrap gap-x-3 font-bold wrap-break-word'>
          {name}
          <a href={`tel:${phone}`} className='text-emerald-800 underline underline-offset-4'>
            {phone}
          </a>
        </p>
        <p className='mt-1 text-sm text-stone-600'>{createdLabel} 신청</p>

        <dl className='mt-4 flex flex-col gap-3'>
          {details.map(({ label, value }) => (
            <div key={label}>
              <dt className='text-sm text-stone-600'>{label}</dt>
              <dd className='wrap-break-word whitespace-pre-line'>{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <DeleteDialog
        label={`${name} 신청 삭제`}
        title='상담 신청을 삭제할까요?'
        description={`${name} 님의 신청 내용과 전화번호가 지워지고 되돌릴 수 없어요.`}
        onDelete={remove}
      />
    </li>
  );
}
