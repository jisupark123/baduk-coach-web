import Image from 'next/image';
import Link from 'next/link';

import { ConsultForm } from '@/app/_components/home/ConsultForm';
import { DetailDialog } from '@/app/_components/home/DetailDialog';
import {
  BLACK,
  SHARED_SCREEN_CURSOR,
  STUDENT_CURSOR,
  TEACHER_CURSOR,
  TOGETHER_CURSORS,
  VARIATIONS,
  WHITE,
} from '@/app/_components/home/exampleGame';
import { GoBoardFigure } from '@/app/_components/home/GoBoardFigure';
import { LessonChoiceProvider } from '@/app/_components/home/LessonChoiceProvider';
import { LessonPlanCard } from '@/app/_components/home/LessonPlanCard';
import { LESSON_PLANS, REPORT_PLANS } from '@/app/_components/home/lessonPlans';
import { LessonSteps } from '@/app/_components/home/LessonSteps';
import { ReportGuide } from '@/app/_components/home/ReportGuide';
import { ReviewMarquee } from '@/app/_components/home/ReviewMarquee';
import { ReviewRoomDialog } from '@/app/_components/home/ReviewRoomDialog';
import { REVIEWS } from '@/app/_components/home/reviews';
import { SectionLink } from '@/app/_components/home/SectionLink';
import { SiteFooter } from '@/app/_components/home/SiteFooter';
import { TEACHERS } from '@/app/_components/home/teachers';
import { hasRole } from '@/features/auth/api/roles';
import { AuthStatus } from '@/features/auth/components/AuthStatus';
import { getPublishedReports } from '@/features/reports/api/queries';
import { Alert, AlertDescription } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';

type HomeProps = {
  searchParams: Promise<{ error?: string }>;
};

// 정한 내용은 docs/marketing/POSITIONING.md "일정 변경, 결석, 환불"이 소유한다
const LESSON_POLICIES = [
  { title: '일정 변경', body: '수업 24시간 전까지는 자유롭게 바꿀 수 있어요.' },
  { title: '24시간 이내 변경과 결석', body: '수업 1회를 쓴 것으로 계산해요. 첫 한 번은 보강해 드려요.' },
  { title: '지각', body: '늦게 들어와도 예정된 시간에 끝나요.' },
  { title: '사범님 사정으로 취소', body: '보강과 환불 중에 고를 수 있어요.' },
  {
    title: '환불',
    body: '첫 수업 전에는 전액, 시작한 뒤에는 남은 수업과 쓰지 않은 리포트만큼 돌려드려요. 레슨에 들어 있는 리포트는 1판을 2만 원으로 계산해요. 위약금은 없고, 요청하면 3영업일 안에 돌려드려요.',
  },
  { title: '이용 기간', body: '수업 4회와 8회 모두 6주 안에 쓰면 돼요.' },
  { title: '레슨 바꾸기', body: '한 묶음 안에서 복기 레슨과 대국 + 복기 레슨을 섞을 수는 없어요.' },
];

const PLAN_TRACKS = [
  {
    id: 'lesson-price',
    name: '레슨',
    body: '사범님과 온라인에서 실시간 1:1로 수업해요.',
    plans: LESSON_PLANS,
    background: '',
  },
  {
    id: 'report-price',
    name: '기보 리포트',
    body: '기보를 보내면 사범님이 분석을 글로 써 드려요.',
    plans: REPORT_PLANS,
    // 위쪽 기보 리포트 소개 구역과 같은 배경
    background: 'bg-stone-200/60',
  },
];

const SECTION = 'px-6 py-20 sm:py-24';
// 첫 세 장면 — 화면 높이를 채운다
const SCENE = 'flex min-h-svh flex-col px-6';
const SCENE_GRID = 'my-auto grid items-center gap-10 py-16 lg:grid-cols-2 lg:gap-16';
const SCENE_HEADING =
  'font-serif-kr text-2xl leading-snug font-bold tracking-tight text-stone-900 sm:text-4xl sm:leading-snug';
const CONTAINER = 'mx-auto w-full max-w-6xl';
const HEADING = 'font-serif-kr text-3xl leading-snug font-bold text-stone-900 sm:text-4xl';
const LEAD = 'mt-4 text-lg leading-8 text-balance text-stone-600';
const CARD = 'rounded-2xl border border-stone-200 bg-white';

function ApplyButton({ text }: { text: string }) {
  return (
    <Button asChild size='lg' className='h-14 px-8 text-lg font-bold'>
      <SectionLink sectionId='apply'>{text}</SectionLink>
    </Button>
  );
}

export default async function Home({ searchParams }: HomeProps) {
  const { error } = await searchParams;
  const [sampleReports, isAdmin] = await Promise.all([getPublishedReports(), hasRole('admin')]);

  return (
    // 홈은 밝은 화면이다. `data-theme='light'` 가 토큰을 라이트로 되돌리고 메인 컬러를 짙은 녹색으로 바꾼다 (globals.css)
    // (docs/marketing/DESIGN_DIRECTION.md)
    <div
      id='top'
      data-theme='light'
      data-smooth-scroll
      className='relative min-h-screen bg-stone-50 font-sans-kr break-keep text-stone-900'
    >
      <header className='absolute inset-x-0 top-0 px-6 py-5'>
        <div className={`${CONTAINER} flex flex-wrap items-center justify-between gap-4`}>
          <SectionLink sectionId='top' className='font-serif-kr text-2xl font-bold text-stone-900'>
            다음 한 수
          </SectionLink>

          <nav className='flex flex-wrap items-center gap-x-6 gap-y-2 text-sm'>
            {isAdmin && (
              <Button asChild variant='outline' size='sm'>
                <Link href='/admin'>관리</Link>
              </Button>
            )}
            <AuthStatus />
          </nav>
        </div>
      </header>

      <main>
        <section className={`${SCENE} pt-20`}>
          <div className={`${CONTAINER} my-auto grid items-center gap-10 py-10 lg:grid-cols-2 lg:gap-16`}>
            <div className='flex flex-col items-start gap-7'>
              <h1 className='font-serif-kr text-4xl leading-tight font-bold tracking-tight text-stone-900 sm:text-5xl sm:leading-tight'>
                바둑은 많이 두는데
                <br />
                기력이 그대로인가요?
              </h1>
              <p className='text-lg leading-8 text-balance text-stone-600 sm:text-xl'>혁신적인 1:1 온라인 바둑 과외</p>

              {error && (
                <Alert variant='destructive' className='max-w-sm text-left'>
                  <AlertDescription>
                    {error === 'guest'
                      ? '게스트는 복기실을 만들 수 없습니다. 로그인 후 다시 시도해 주세요.'
                      : '복기실을 만들지 못했습니다. 다시 시도해 주세요.'}
                  </AlertDescription>
                </Alert>
              )}

              <ApplyButton text='무료 상담 신청하기' />
            </div>

            {/* 첫 화면에서 바로 "사범님과 같은 판에 함께 놓는다"가 보이게 한다 */}
            <div className={`${CARD} mx-auto w-full max-w-lg p-3 shadow-2xl shadow-stone-900/20 sm:p-5`}>
              <GoBoardFigure
                cols={9}
                rows={7}
                black={BLACK}
                white={WHITE}
                variations={VARIATIONS}
                cursors={[TEACHER_CURSOR, STUDENT_CURSOR]}
                label='사범님과 내가 같은 바둑판에 번갈아 수를 놓아 보는 모습'
              />
            </div>
          </div>
        </section>

        <section className={`${SCENE} bg-stone-100`}>
          <div className={`${CONTAINER} ${SCENE_GRID}`}>
            <div>
              <h2 className={SCENE_HEADING}>
                AI는 좋은 수를 보여 주지만,
                <br />
                이유는 말해 주지 않아요
              </h2>
            </div>
            <div className={`${CARD} mx-auto w-full max-w-lg p-3 sm:p-5`}>
              <GoBoardFigure
                cols={9}
                rows={7}
                black={BLACK}
                white={WHITE}
                aiMove={[5, 4]}
                label='AI가 추천한 자리만 표시된 바둑판'
              />
            </div>
          </div>
        </section>

        {/* 화면 공유 수업과의 비교 — 불편했다는 주장은 쓰지 않고 방식의 차이만 적는다 (docs/marketing/POSITIONING.md "대안과 경쟁") */}
        <section className={SCENE}>
          <div className={`${CONTAINER} my-auto grid items-center gap-10 py-16 lg:grid-cols-2 lg:gap-16 lg:py-6`}>
            <div>
              <h2 className={SCENE_HEADING}>
                사범님이 바로 앞에
                <br />
                앉아 있는 것처럼
              </h2>
              <p className={LEAD}>직접 만든 복기실에서, 설치 없이 링크 하나로 만나요.</p>
              <div className='mt-8'>
                <ApplyButton text='무료 상담 신청하기' />
              </div>
            </div>

            {/* 기존 방식은 작은 무채색 창 속의 판으로, 우리 방식은 큰 나무 판과 참가자 색으로 그려 한눈에 갈리게 한다 */}
            <ul className='mx-auto flex w-full max-w-lg flex-col gap-6'>
              <li className='flex items-center gap-4 sm:gap-6 sm:px-5'>
                <div className='w-32 shrink-0 overflow-hidden rounded-xl bg-stone-700 px-2 pb-2 sm:w-44'>
                  <div className='flex items-center gap-1.5 px-1 py-2 text-xs font-medium whitespace-nowrap text-white sm:text-sm'>
                    <span aria-hidden className='size-2 rounded-full bg-stone-400' />
                    <span aria-hidden className='size-2 rounded-full bg-stone-400' />
                    <span className='ml-1'>사범님 화면</span>
                  </div>
                  <GoBoardFigure
                    cols={9}
                    rows={7}
                    black={BLACK}
                    white={WHITE}
                    variations={VARIATIONS.slice(0, 1)}
                    cursors={[SHARED_SCREEN_CURSOR]}
                    isMuted
                    label='사범님만 수를 놓는, 사범님 화면 속 바둑판'
                  />
                </div>
                <div>
                  <p className='flex flex-wrap items-center gap-x-3 gap-y-1'>
                    <span className='rounded-full bg-stone-700 px-4 py-1 font-bold text-white'>기존 방식</span>
                  </p>
                  <h3 className='mt-2 text-lg leading-7 font-bold text-stone-700'>단순 화면 공유</h3>
                  <p className='mt-1 text-sm leading-5 text-stone-600'>
                    사범님의 화면만 볼 수 있어요.
                    <br />내 생각을 말로만 설명해야 해요.
                  </p>
                </div>
              </li>

              <li className='flex flex-col gap-4 rounded-2xl border-2 border-emerald-800 bg-white p-3 shadow-xl shadow-stone-900/15 sm:p-4'>
                <div className='px-1 pt-1'>
                  <p className='flex flex-wrap items-center gap-x-3 gap-y-1'>
                    <span className='rounded-full bg-emerald-800 px-4 py-1 text-lg font-bold text-white sm:text-xl'>
                      우리 방식
                    </span>
                  </p>
                  <h3 className='mt-3 text-xl leading-8 font-bold text-stone-900 sm:text-2xl'>
                    실시간 마우스 공유 & 같은 판 편집
                  </h3>
                  <div className='mt-2 flex flex-wrap items-end justify-between gap-3'>
                    <p className='text-base leading-snug text-stone-600'>
                      {/* 내가 생각한 수를 놓으면 사범님이 그 자리에서 이어서 놓아 줘요. */}
                      사범님과 같은 판에서 소통해요.
                      <br />내 생각을 판에 바로 놓아볼 수 있어요.
                    </p>
                    <ReviewRoomDialog buttonText='자세히 알아보기' />
                  </div>
                </div>
                <GoBoardFigure
                  cols={9}
                  rows={7}
                  black={BLACK}
                  white={WHITE}
                  variations={VARIATIONS}
                  cursors={TOGETHER_CURSORS}
                  label='사범님과 내가 같은 바둑판에 번갈아 수를 놓는 모습'
                />
              </li>
            </ul>
          </div>
        </section>

        <section id='lesson' className={`${SECTION} bg-stone-100`}>
          <div className={CONTAINER}>
            <h2 className={`${HEADING} text-center`}>레슨은 이렇게 진행해요</h2>

            <LessonSteps />
          </div>
        </section>

        <section id='report' className={`${SECTION} bg-stone-200/60`}>
          <div className={CONTAINER}>
            <div className='flex flex-wrap items-end justify-between gap-6'>
              <div>
                <h2 className={`${HEADING} text-balance`}>내 기보가 한 권의 책으로</h2>
                <p className={LEAD}>사범님이 한 수 한 수 직접 살펴보고, 해설을 써 드려요.</p>
              </div>
              <Button asChild size='lg' className='h-14 px-8 text-lg font-bold'>
                <SectionLink sectionId='report-price'>1판 체험하기</SectionLink>
              </Button>
            </div>

            <ReportGuide samples={sampleReports} />
          </div>
        </section>

        <section id='teachers' className={SECTION}>
          <div className={CONTAINER}>
            <h2 className={HEADING}>바둑은 누구에게 배우는지가 중요해요</h2>
            <p className={LEAD}>실력은 물론이고, 전문적인 교육 경력까지 갖춘 사범님이 직접 알려 드려요.</p>

            {TEACHERS.length > 0 && (
              <ul className='mt-12 flex flex-col gap-6'>
                {TEACHERS.map(({ name, rank, summary, careers, photoSrc }) => (
                  <li key={name} className={`${CARD} flex flex-col overflow-hidden md:flex-row`}>
                    <div className='relative aspect-4/5 w-full shrink-0 bg-stone-200 md:w-72'>
                      {photoSrc ? (
                        <Image
                          src={photoSrc}
                          alt={`${name} 사범님`}
                          fill
                          sizes='(min-width: 768px) 288px, 100vw'
                          className='object-cover'
                        />
                      ) : (
                        // 사진이 아직 없는 사범님은 이름 첫 글자로 자리를 채운다
                        <span
                          aria-hidden
                          className='flex size-full items-center justify-center font-serif-kr text-6xl font-bold text-stone-500'
                        >
                          {name.slice(0, 1)}
                        </span>
                      )}
                    </div>
                    <div className='flex flex-1 flex-col gap-6 p-7 sm:p-9'>
                      <div>
                        <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
                          <h3 className='font-serif-kr text-2xl font-bold text-stone-900'>{name} 사범님</h3>
                          <span className='rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-800'>
                            {rank}
                          </span>
                        </div>
                        <p className='mt-2 leading-7 text-stone-600'>{summary}</p>
                      </div>
                      <div className='grid gap-6 lg:grid-cols-2'>
                        {careers.map(({ title, items }) => (
                          <div key={title}>
                            <h4 className='font-bold text-stone-900'>{title}</h4>
                            <ul className='mt-2 flex list-disc flex-col gap-1 pl-5 leading-7 text-stone-600'>
                              {items.map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {REVIEWS.length > 0 && (
          <section className='bg-stone-100 py-20 sm:py-24'>
            <h2 className={`${HEADING} px-6 text-center`}>수강생 후기</h2>
            <ReviewMarquee reviews={REVIEWS} />
          </section>
        )}

        <LessonChoiceProvider>
          <section id='price'>
            <div className='px-6 pt-20 sm:pt-24'>
              <div className={CONTAINER}>
                <h2 className={HEADING}>한 번 배워 보고 정하세요</h2>
                <p className={LEAD}>나와 맞는지, 체험으로 먼저 확인해 보세요.</p>
              </div>
            </div>

            {/* 트랙마다 화면 폭을 채우는 띠로 나눠, 배경이 바뀌는 곳에서 다른 상품이 시작된다는 것을 보여 준다 */}
            {PLAN_TRACKS.map(({ id, name, body, plans, background }) => (
              <div key={id} id={id} className={`px-6 py-16 sm:py-20 ${background}`}>
                <div className={CONTAINER}>
                  <h3 className='font-serif-kr text-2xl leading-snug font-bold text-stone-900 sm:text-3xl'>{name}</h3>
                  <p className='mt-3 text-lg leading-8 text-stone-600'>{body}</p>
                  <ul
                    className={`mt-10 grid gap-8 lg:gap-5 ${plans.length === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3'}`}
                  >
                    {plans.map((plan) => (
                      <LessonPlanCard key={plan.id} plan={plan} />
                    ))}
                  </ul>
                </div>
              </div>
            ))}

            <div id='policy' className='px-6 py-12'>
              <div className={`${CONTAINER} flex flex-wrap items-center justify-between gap-5`}>
                <div className='leading-7 text-stone-600'>
                  <p>레슨 일정은 24시간 전까지 자유롭게 바꿀 수 있어요.</p>
                  <p>중간에 그만두면 남은 만큼 돌려드려요. 위약금은 없어요.</p>
                </div>
                <DetailDialog
                  buttonText='자세히 알아보기'
                  subject='일정 변경과 환불'
                  title='일정 변경과 환불'
                  description='일정 변경과 결석 기준은 레슨에만 적용돼요.'
                >
                  <dl className='flex flex-col gap-4'>
                    {LESSON_POLICIES.map(({ title, body }) => (
                      <div key={title}>
                        <dt className='font-bold'>{title}</dt>
                        <dd className='leading-7 text-stone-600'>{body}</dd>
                      </div>
                    ))}
                  </dl>
                </DetailDialog>
              </div>
            </div>
          </section>

          <section id='apply' className={`${SECTION} bg-stone-100`}>
            <div className={`${CONTAINER} grid gap-12 lg:grid-cols-2 lg:gap-16`}>
              <div>
                <h2 className={HEADING}>
                  <span className='text-emerald-800'>무료 상담</span>부터 시작해요
                </h2>

                <p className='mt-4 text-lg leading-8 text-stone-600'>상담은 언제나 환영입니다. 편하게 연락주세요.</p>
              </div>

              <ConsultForm />
            </div>
          </section>
        </LessonChoiceProvider>
      </main>

      <SiteFooter />
    </div>
  );
}
