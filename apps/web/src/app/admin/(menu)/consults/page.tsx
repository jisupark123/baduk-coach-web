'use client';

import { useQuery } from '@tanstack/react-query';

import { ConsultRow } from '@/app/admin/(menu)/consults/_components/ConsultRow';
import { formatTime } from '@/app/admin/_components/format-time';
import { ListLoading } from '@/app/admin/_components/ListLoading';
import { getAllConsults } from '@/features/consults/api/queries';
import { throwWithoutData } from '@/shared/lib/query-client';

export default function AdminConsultsPage() {
  const { data: consults } = useQuery({
    queryKey: ['admin', 'consults'],
    queryFn: getAllConsults,
    throwOnError: throwWithoutData,
  });

  return (
    <>
      <h1 className='text-2xl font-bold'>상담 신청</h1>

      {!consults ? (
        <ListLoading />
      ) : consults.length === 0 ? (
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
