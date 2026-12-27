'use client';

import { useCallback, useEffect, useState } from 'react';
import { SoundProvider } from '@dodagames/go';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';

import { JoinedRoom } from '@/app/rooms/_components/JoinedRoom';
import { RoomLoading } from '@/app/rooms/_components/RoomLoading';
import { RoomRejoin } from '@/app/rooms/_components/RoomRejoin';
import { RoomUnavailable } from '@/app/rooms/_components/RoomUnavailable';
import { roomQuery } from '@/features/rooms/api/room-query';
import { throwWithoutData } from '@/shared/lib/query-client';
import { loginPath, roomPath } from '@/shared/utils/paths';

/** 방에 들어갈 수 있는지에 따라 방 · 재입장 요청 · 안내 가운데 하나를 보여 준다 */
function RoomEntrance({ roomId }: { roomId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isExiting, setIsExiting] = useState(false);
  const { data: entry } = useQuery({
    ...roomQuery(roomId),
    enabled: !isExiting,
    throwOnError: throwWithoutData,
  });

  const setExiting = useCallback(
    (exiting: boolean) => {
      setIsExiting(exiting);
      // 이미 나간 요청의 결과도 버린다
      if (exiting) void queryClient.cancelQueries({ queryKey: roomQuery(roomId).queryKey });
    },
    [queryClient, roomId],
  );

  const isSignedOut = entry?.status === 'signed_out';

  useEffect(() => {
    if (isSignedOut) router.replace(loginPath(roomPath(roomId)));
  }, [isSignedOut, router, roomId]);

  if (!entry || isSignedOut) return <RoomLoading />;
  if (entry.status === 'expired') return <RoomRejoin roomId={roomId} initialWaiting={entry.isRequested} />;
  if (entry.status === 'unavailable') return <RoomUnavailable />;

  return <JoinedRoom entry={entry} setExiting={setExiting} />;
}

export function RoomScreen() {
  const roomId = useSearchParams().get('id');

  if (!roomId) return <RoomUnavailable />;

  return (
    <SoundProvider>
      {/* 다른 방으로 옮기면 상태를 모두 새로 만든다 */}
      <RoomEntrance key={roomId} roomId={roomId} />
    </SoundProvider>
  );
}
