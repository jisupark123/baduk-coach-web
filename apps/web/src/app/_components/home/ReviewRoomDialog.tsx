'use client';

import { DetailDialog } from '@/app/_components/home/DetailDialog';
import { ReviewRoomVideo } from '@/app/_components/home/ReviewRoomVideo';
import type { HomeEventProps } from '@/features/analytics/events/home.type';
import { track } from '@/features/analytics/track';

const REVIEW_ROOM_POINTS: readonly { title: string; body: string }[] = [
  { title: '서로의 커서가 보여요', body: '사범님이 어디를 보고 있는지 판 위에서 바로 알 수 있어요.' },
  { title: '바둑판에 함께 놓아봐요', body: '내가 한 수 놓으면 사범님이 다음 수를 이어서 놓아요.' },
  {
    title: '프로그램 설치가 필요 없어요',
    body: '복기실은 사이트 내에서 제공해요.',
  },
];

type ReviewRoomDialogProps = {
  buttonText: string;
  /** 버튼이 놓인 자리. 연 것을 이 이름으로 기록한다 */
  place: HomeEventProps['review_room_opened']['place'];
};

/** 실제 복기실을 녹화한 영상을 여는 버튼 */
export function ReviewRoomDialog({ buttonText, place }: ReviewRoomDialogProps) {
  return (
    <DetailDialog
      wide
      buttonText={buttonText}
      subject='복기실'
      title='실제 복기실이에요'
      description=''
      onOpen={() => track({ kind: 'review_room_opened', props: { place } })}
    >
      <ReviewRoomVideo />
      <ul className='grid gap-5 md:grid-cols-3'>
        {REVIEW_ROOM_POINTS.map(({ title, body }) => (
          <li key={title}>
            <h3 className='text-lg leading-7 font-bold'>{title}</h3>
            <p className='mt-1 leading-7 text-stone-600'>{body}</p>
          </li>
        ))}
      </ul>
    </DetailDialog>
  );
}
