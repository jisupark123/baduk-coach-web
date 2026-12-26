/** 홈에 보여 주는 수강생 후기 */
export type Review = {
  body: string;
  /** 쓴 사람 — 실명 대신 기력과 나이대로 적는다 */
  author: string;
  lesson: string;
  /** 자리를 채우려고 지어낸 후기. "예시"라고 표시하고 운영 빌드에서는 보이지 않는다 */
  isSample: boolean;
};

/** 홈에 후기 구역을 보일지. 다시 쓸 때 true 로 바꾼다 */
export const IS_REVIEWS_ENABLED: boolean = false;

// TODO: 실제 수강생에게 게시 동의를 받은 후기로 바꾸고 isSample 을 false 로 적는다
const ALL_REVIEWS: readonly Review[] = [
  {
    body: '몇 년째 같은 자리에서 맴돌았는데, 제가 싸움을 너무 일찍 건다는 걸 처음 알았어요. 요즘은 두기 전에 한 번 더 보게 돼요.',
    author: '타이젬 3단 · 40대',
    lesson: '복기 레슨',
    isSample: true,
  },
  {
    body: '제가 생각한 수를 직접 놓아 볼 수 있어서 좋았어요. 말로 설명하기 어려웠던 부분도 바로 여쭤보게 되더라고요.',
    author: '한게임 5급 · 30대',
    lesson: '복기 레슨',
    isSample: true,
  },
  {
    body: 'AI로 볼 때는 그런가 보다 하고 넘겼던 수를, 왜 거기인지 이유까지 들으니 기억에 오래 남아요.',
    author: '타이젬 1단 · 50대',
    lesson: '복기 레슨',
    isSample: true,
  },
  {
    body: '사범님과 둔 판을 바로 복기하니까 그때 무슨 생각을 했는지 생생해요. 두 시간이 금방 지나갔어요.',
    author: '한게임 2단 · 40대',
    lesson: '대국 + 복기 레슨',
    isSample: true,
  },
  {
    body: '퇴근하고 집에서 링크만 누르면 되니까 편해요. 근처에 배울 곳이 없어서 포기하고 있었거든요.',
    author: '타이젬 4급 · 30대',
    lesson: '복기 레슨',
    isSample: true,
  },
  {
    body: '시간 맞추기가 어려워서 리포트부터 받아 봤어요. 참고도가 같이 있어서 혼자 다시 놓아 보기 좋았어요.',
    author: '타이젬 2단 · 50대',
    lesson: '기보 리포트',
    isSample: true,
  },
  {
    body: '너무 못 둬서 부끄러웠는데 편하게 대해 주셨어요. 모르는 걸 모른다고 말할 수 있어서 좋았습니다.',
    author: '한게임 12급 · 20대',
    lesson: '레슨 체험하기',
    isSample: true,
  },
  {
    body: '끝내기에서 매번 뒤집혔는데, 어디부터 봐야 하는지 순서를 잡아 주셨어요. 이제 막판에 덜 허둥대요.',
    author: '타이젬 5단 · 40대',
    lesson: '복기 레슨',
    isSample: true,
  },
  {
    body: '수업이 끝날 때 다음 판에서 해 볼 것을 하나 정해 주세요. 하나만 신경 쓰면 되니까 부담이 없어요.',
    author: '한게임 1급 · 60대',
    lesson: '대국 + 복기 레슨',
    isSample: true,
  },
  {
    body: '이긴 판을 보냈는데 아쉬운 장면이 이렇게 많을 줄 몰랐어요. 잘한 점도 짚어 주셔서 재미있게 읽었어요.',
    author: '타이젬 6단 · 30대',
    lesson: '기보 리포트',
    isSample: true,
  },
];

export const REVIEWS = ALL_REVIEWS.filter(({ isSample }) => !isSample || process.env.NODE_ENV !== 'production');
