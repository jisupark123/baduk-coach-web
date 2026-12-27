import { Skeleton } from '@/shared/components/ui/skeleton';

/** 관리 화면의 목록을 읽는 동안 보이는 자리 */
export function ListLoading() {
  return (
    <div className='flex flex-col gap-3'>
      <Skeleton className='h-24 w-full rounded-xl' />
      <Skeleton className='h-24 w-full rounded-xl' />
    </div>
  );
}
