'use client';

import { useQuery } from '@tanstack/react-query';

import { LessonRequestRow } from '@/app/admin/(menu)/lesson-requests/_components/LessonRequestRow';
import { formatTime } from '@/app/admin/_components/format-time';
import { ListLoading } from '@/app/admin/_components/ListLoading';
import { getAllLessonRequests } from '@/features/lesson-requests/api/queries';
import { throwWithoutData } from '@/shared/lib/query-client';

export default function AdminLessonRequestsPage() {
  const { data: requests } = useQuery({
    queryKey: ['admin', 'lesson-requests'],
    queryFn: getAllLessonRequests,
    throwOnError: throwWithoutData,
  });

  return (
    <>
      <div>
        <h1 className='text-2xl font-bold'>수업 변경·취소·환불 요청</h1>
        <p className='mt-2 text-stone-600'>
          본인인지 확인하지 않고 받은 요청이에요. 수강생에게 연락해 확인한 뒤 처리해 주세요.
        </p>
      </div>

      {!requests ? (
        <ListLoading />
      ) : requests.length === 0 ? (
        <p className='rounded-xl border border-dashed border-stone-300 p-10 text-center text-stone-600'>
          아직 받은 요청이 없어요.
        </p>
      ) : (
        <ul className='flex flex-col gap-3'>
          {requests.map((request) => (
            <LessonRequestRow key={request.id} request={request} createdLabel={formatTime(request.createdAt)} />
          ))}
        </ul>
      )}
    </>
  );
}
