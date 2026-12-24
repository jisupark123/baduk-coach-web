'use client';

/**
 * 실제 복기실을 녹화한 영상. 소리는 없다.
 * 다이얼로그를 열었을 때만 브라우저에서 그려지므로 `window`를 바로 읽는다. 움직임 줄이기를 켠 사람에게는 자동으로 재생하지 않는다.
 */
export function ReviewRoomVideo() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <video
      src='/lesson/review-room.mp4'
      poster='/lesson/review-room.jpg'
      width={1280}
      height={720}
      autoPlay={!reducedMotion}
      loop
      muted
      playsInline
      controls
      preload='metadata'
      aria-label='복기실 화면 녹화. 수순을 앞뒤로 넘겨 본 뒤 사범님과 학생이 같은 판에 번갈아 돌을 놓아 본다.'
      className='h-auto w-full rounded-xl border border-stone-200 bg-stone-900'
    />
  );
}
