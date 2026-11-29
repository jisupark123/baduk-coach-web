import { Skeleton } from '@/shared/components/ui/skeleton';

/** 방 화면과 같은 골격(반상 + 사이드바)을 그려 로딩이 끝나도 레이아웃이 튀지 않게 한다 */
export default function RoomLoading() {
  return (
    <div className='flex h-svh flex-col overflow-hidden bg-background md:flex-row landscape:flex-row'>
      <main className='flex shrink-0 flex-col items-center justify-center gap-2 p-4 md:min-w-0 md:flex-1 md:p-8 landscape:min-w-0 landscape:flex-1'>
        <Skeleton className='aspect-square w-full rounded-lg' style={{ maxWidth: 'min(42rem, calc(100svh - 6rem))' }} />
        <Skeleton className='h-8 w-full max-w-2xl md:h-5' />
      </main>

      <aside className='flex min-h-0 flex-1 flex-col gap-4 border-t border-border bg-card p-4 md:w-80 md:flex-none md:shrink-0 md:border-t-0 md:border-l landscape:w-80 landscape:flex-none landscape:shrink-0 landscape:border-t-0 landscape:border-l'>
        <div className='flex items-center gap-2'>
          <Skeleton className='size-8 rounded-full' />
          <Skeleton className='size-8 rounded-full' />
          <Skeleton className='size-8 rounded-full' />
        </div>
        <Skeleton className='h-5 w-2/3' />
        <Skeleton className='h-10 w-full' />
        <Skeleton className='h-24 w-full' />
        <Skeleton className='h-10 w-full' />
      </aside>
    </div>
  );
}
