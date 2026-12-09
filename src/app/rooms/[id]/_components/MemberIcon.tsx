import { UserRound } from 'lucide-react';

import { cn } from '@/shared/utils/css';

const SIZE_CLASS = {
  sm: 'size-5 [&>svg]:size-3',
  default: 'size-6 [&>svg]:size-4',
} as const;

/**
 * 복기방 사용자 프로필 표시. 사진 · 이니셜 대신 사용자 색 배경 + 사람 아이콘으로 통일한다.
 * 색이 곧 이 사람의 커서·변화도 돌 링 색이다 (room_members.color 단일 출처).
 * 아직 멤버가 아니어서 색이 없으면(입장 요청 등) 중립색으로 그린다.
 */
export function MemberIcon({
  color,
  size = 'default',
  className,
}: {
  color?: string;
  size?: keyof typeof SIZE_CLASS;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full text-white',
        !color && 'bg-zinc-400',
        SIZE_CLASS[size],
        className,
      )}
      style={color ? { backgroundColor: color } : undefined}
    >
      <UserRound />
    </span>
  );
}
