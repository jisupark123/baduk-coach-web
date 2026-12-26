import { notFound } from 'next/navigation';

import { ConsultRow } from '@/app/admin/(menu)/consults/_components/ConsultRow';
import { hasRole } from '@/features/auth/api/roles';
import { getAllConsults } from '@/features/consults/api/queries';

const formatTime = (value: string) =>
  new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(
    new Date(value),
  );

export default async function AdminConsultsPage() {
  // layout 과 page 는 함께 렌더되므로 여기서도 확인한다
  if (!(await hasRole('admin'))) notFound();

  const consults = await getAllConsults();

  return (
    <>
      <h1 className='text-2xl font-bold'>상담 신청</h1>

      {consults.length === 0 ? (
        <p className='rounded-xl border border-dashed border-stone-300 p-10 text-center text-stone-600'>
          아직 받은 신청이 없어요.
        </p>
      ) : (
        <ul className='flex flex-col gap-3'>
          {consults.map((consult) => (
            <ConsultRow key={consult.id} consult={consult} createdLabel={formatTime(consult.createdAt)} />
          ))}
        </ul>
      )}
    </>
  );
}
