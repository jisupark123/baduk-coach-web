'use client';

import { useQuery } from '@tanstack/react-query';

import { RoomRow } from '@/app/admin/(menu)/rooms/_components/RoomRow';
import { ListLoading } from '@/app/admin/_components/ListLoading';
import { getAllRooms } from '@/features/rooms/api/admin-queries';
import { CreateRoomDialog } from '@/features/rooms/components/CreateRoomDialog';
import { throwWithoutData } from '@/shared/lib/query-client';

const formatTime = (value: string) =>
  new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Seoul',
  }).format(new Date(value));

export default function AdminRoomsPage() {
  const { data: rooms } = useQuery({
    queryKey: ['admin', 'rooms'],
    queryFn: getAllRooms,
    throwOnError: throwWithoutData,
  });

  return (
    <>
      <div className='flex flex-wrap items-end justify-between gap-4'>
        <div>
          <h1 className='text-2xl font-bold'>복기방</h1>
          <p className='mt-1 text-stone-600'>지금 열려 있는 방이에요. 모두 나간 방은 10분쯤 뒤에 저절로 지워져요.</p>
        </div>
        <CreateRoomDialog compact />
      </div>

      {!rooms ? (
        <ListLoading />
      ) : rooms.length === 0 ? (
        <p className='rounded-xl border border-dashed border-stone-300 p-10 text-center text-stone-600'>
          열려 있는 복기방이 없어요.
        </p>
      ) : (
        <ul className='flex flex-col gap-3'>
          {rooms.map((room) => (
            <RoomRow
              key={room.id}
              room={room}
              createdLabel={formatTime(room.createdAt)}
              activeLabel={formatTime(room.lastActiveAt)}
            />
          ))}
        </ul>
      )}
    </>
  );
}
