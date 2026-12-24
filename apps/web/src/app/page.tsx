import Image from 'next/image';
import Link from 'next/link';

import { ConsultForm } from '@/app/_components/home/ConsultForm';
import { DetailDialog } from '@/app/_components/home/DetailDialog';
import { BLACK, STUDENT_CURSOR, TEACHER_CURSOR, VARIATIONS, WHITE } from '@/app/_components/home/exampleGame';
import { GoBoardFigure } from '@/app/_components/home/GoBoardFigure';
import { LessonChoiceProvider } from '@/app/_components/home/LessonChoiceProvider';
import { LessonPlanCard } from '@/app/_components/home/LessonPlanCard';
import { LESSON_PLANS, REPORT_PLANS } from '@/app/_components/home/lessonPlans';
import { LessonSteps } from '@/app/_components/home/LessonSteps';
import { ReportGuide } from '@/app/_components/home/ReportGuide';
import { SectionLink } from '@/app/_components/home/SectionLink';
import { TEACHERS } from '@/app/_components/home/teachers';
import { getMyProfile } from '@/features/auth/api/profile';
import { hasRole } from '@/features/auth/api/roles';
import { AuthStatus } from '@/features/auth/components/AuthStatus';
import { getPublishedReports } from '@/features/reports/api/queries';
import { CreateRoomDialog } from '@/features/rooms/components/CreateRoomDialog';
import { Alert, AlertDescription } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';

type HomeProps = {
  searchParams: Promise<{ error?: string }>;
};

// 화면 공유 수업과의 비교 — 불편했다는 주장은 쓰지 않고 방식의 차이만 적는다 (docs/marketing/POSITIONING.md "대안과 경쟁")
const COMPARISONS = [
  {
    name: '화면 공유 수업',
    title: '화면을 보면서 배워요',
    body: '판은 사범님 화면에 있어요. 내가 생각한 수는 말로 설명해요.',
    cursors: [TEACHER_CURSOR],
    variations: VARIATIONS.slice(0, 1),
    label: '사범님의 커서만 보이는 바둑판',
    isOurs: false,
  },
  {
    name: '다음 한 수',
    title: '나도 같은 판에 직접 놓아요',
    body: '내가 생각한 수를 놓으면 사범님이 그 자리에서 이어서 놓아 줘요.',
    cursors: [TEACHER_CURSOR, STUDENT_CURSOR],
    variations: VARIATIONS,
    label: '사범님과 나의 커서, 함께 놓아 본 수가 보이는 바둑판',
    isOurs: true,
  },
];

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
    name: '레슨',
    title: '사범님과 실시간으로 배워요',
    body: '정해진 시간에 온라인에서 1:1로 만나 같은 판을 보며 이야기해요.',
    plans: LESSON_PLANS,
  },
  {
    name: '기보 분석',
    title: '사범님의 분석을 글로 받아요',
    body: '시간을 맞추지 않아도 돼요. 기보를 보내면 사범님이 리포트를 써 드려요.',
    plans: REPORT_PLANS,
  },
];

const OUTCOMES = [
  { title: '내 바둑의 버릇이 보여요', body: '같은 실수가 어디서 되풀이되는지 사범님이 판 위에서 보여 줘요.' },
  { title: '혼자 둘 때도 생각하는 순서가 생겨요', body: '수업에서 익힌 순서대로 장면을 보게 돼요.' },
  { title: '다음 판에서 해 볼 것이 정해져요', body: '수업이 끝나면 다음 대국에서 무엇을 시도할지 알고 나가요.' },
];

const SECTION = 'px-6 py-20 sm:py-24';
// 첫 세 장면 — 화면 높이를 채우고, 스크롤이 멈출 때 가까운 장면에 맞춰진다 (globals.css `data-scroll-snap`)
const SCENE = 'flex min-h-svh snap-start flex-col px-6';
const SCENE_GRID = 'my-auto grid items-center gap-10 py-16 lg:grid-cols-2 lg:gap-16';
const SCENE_HEADING =
  'font-serif-kr text-2xl leading-snug font-bold tracking-tight text-stone-900 sm:text-4xl sm:leading-snug';
const CONTAINER = 'mx-auto w-full max-w-6xl';
const HEADING = 'font-serif-kr text-3xl leading-snug font-bold text-stone-900 sm:text-4xl';
const LEAD = 'mt-4 text-lg leading-8 text-balance text-stone-600';
const CARD = 'rounded-2xl border border-stone-200 bg-white';

function ApplyButton() {
  return (
    <Button asChild size='lg' className='h-14 px-8 text-lg font-bold'>
      <SectionLink sectionId='apply'>과외 상담 신청하기</SectionLink>
    </Button>
  );
}

export default async function Home({ searchParams }: HomeProps) {
  const { error } = await searchParams;
  const [profile, sampleReports, isAdmin] = await Promise.all([
    getMyProfile(),
    getPublishedReports(),
    hasRole('admin'),
  ]);

  // 게스트는 초대받은 방에만 들어간다. 방을 만들려면 로그인해야 한다 (create_room RPC 가 거부).
  const canCreateRoom = Boolean(profile) && !profile?.is_guest;

  return (
    // 홈은 밝은 화면이다. `data-theme='light'` 가 토큰을 라이트로 되돌리고 메인 컬러를 짙은 녹색으로 바꾼다 (globals.css)
    // (docs/marketing/DESIGN_DIRECTION.md)
    <div
      id='top'
      data-theme='light'
      data-scroll-snap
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
                많이 두는데도
                <br />
                기력이 그대로인가요?
              </h1>
              <p className='text-lg leading-8 text-balance text-stone-600 sm:text-xl'>
                혼자서는 찾기 어려운 이유를 사범님과 1:1로 함께 찾는 온라인 바둑 과외예요.
              </p>

              {error && (
                <Alert variant='destructive' className='max-w-sm text-left'>
                  <AlertDescription>
                    {error === 'guest'
                      ? '게스트는 복기실을 만들 수 없습니다. 로그인 후 다시 시도해 주세요.'
                      : '복기실을 만들지 못했습니다. 다시 시도해 주세요.'}
                  </AlertDescription>
                </Alert>
              )}

              <ApplyButton />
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
              <p className={LEAD}>왜 좋은 수인지 모르면, 비슷한 장면에서 또 헤매게 돼요.</p>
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

        <section className={SCENE}>
          <div className={`${CONTAINER} ${SCENE_GRID}`}>
            <div>
              <h2 className={SCENE_HEADING}>
                사범님이 바로 앞에
                <br />
                앉아 있는 것처럼
              </h2>
              <p className={`${LEAD} mb-8`}>
                왜 그 수인지, 어떤 순서로 생각하면 되는지 사범님이 판 위에서 설명해 줘요.
              </p>
              <ApplyButton />
            </div>
            <ul className='flex flex-col gap-4'>
              {COMPARISONS.map(({ name, title, body, cursors, variations, label, isOurs }) => (
                <li
                  key={name}
                  className={`flex items-center gap-4 rounded-2xl border p-4 sm:gap-6 sm:p-5 ${isOurs ? 'border-emerald-800 bg-white shadow-lg shadow-stone-900/10' : 'border-stone-200 bg-stone-100'}`}
                >
                  <div className='w-28 shrink-0 sm:w-52'>
                    <GoBoardFigure
                      cols={9}
                      rows={7}
                      black={BLACK}
                      white={WHITE}
                      variations={variations}
                      cursors={cursors}
                      label={label}
                    />
                  </div>
                  <div>
                    <p className={`text-sm font-bold ${isOurs ? 'text-emerald-800' : 'text-stone-600'}`}>{name}</p>
                    <h3 className='mt-1 text-lg leading-7 font-bold text-stone-900'>{title}</h3>
                    <p className='mt-1 leading-7 text-stone-600'>{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id='lesson' className={`${SECTION} bg-stone-100`}>
          <div className={CONTAINER}>
            <h2 className={`${HEADING} text-center`}>레슨은 이렇게 진행해요</h2>

            <LessonSteps />

            <h2 className={`${HEADING} mt-24 text-center`}>수업이 없는 날에는 기보 리포트</h2>
            <p className={`${LEAD} text-center`}>레슨에 들어 있고, 레슨 없이 따로 신청할 수도 있어요.</p>

            <ReportGuide samples={sampleReports} />
          </div>
        </section>

        <section id='teachers' className={SECTION}>
          <div className={CONTAINER}>
            <h2 className={HEADING}>직접 모신 사범님께 배워요</h2>
            <p className={LEAD}>실력뿐 아니라 전문적인 교육 경력까지 갖춘 사범님을 직접 모셨어요.</p>
            <p className='mt-2 text-lg leading-8 text-stone-600'>
              사범님을 직접 찾지 않아도 돼요. 기력과 배우고 싶은 것, 가능한 시간에 맞춰 연결해 드려요.
            </p>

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

        <section className={`${SECTION} bg-stone-100`}>
          <div className={CONTAINER}>
            <h2 className={`${HEADING} text-center`}>수업을 받고 나면</h2>
            <ol className='mt-12 grid gap-5 lg:grid-cols-3'>
              {OUTCOMES.map(({ title, body }, index) => (
                <li key={title} className={`${CARD} p-7`}>
                  <span aria-hidden className='font-serif-kr text-2xl font-bold text-emerald-800'>
                    {index + 1}
                  </span>
                  <h3 className='mt-3 text-lg leading-7 font-bold text-stone-900'>{title}</h3>
                  <p className='mt-2 leading-7 text-stone-600'>{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <LessonChoiceProvider>
          <section id='price' className={SECTION}>
            <div className={CONTAINER}>
              <h2 className={HEADING}>수업료</h2>
              <p className={LEAD}>사범님과 실시간으로 배우거나, 내 기보의 분석을 글로 받아 보세요.</p>

              {PLAN_TRACKS.map(({ name, title, body, plans }) => (
                <div key={name} className='mt-16'>
                  <p className='font-bold text-emerald-800'>{name}</p>
                  <h3 className='mt-1 font-serif-kr text-2xl leading-snug font-bold text-stone-900'>{title}</h3>
                  <p className='mt-2 text-lg leading-8 text-stone-600'>{body}</p>
                  <ul
                    className={`mt-10 grid gap-8 lg:gap-5 ${plans.length === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3'}`}
                  >
                    {plans.map((plan) => (
                      <LessonPlanCard key={plan.id} plan={plan} />
                    ))}
                  </ul>
                </div>
              ))}

              <div className='mt-8 flex flex-wrap items-center justify-between gap-5'>
                <div className='leading-7 text-stone-600'>
                  <p>레슨 일정은 24시간 전까지 자유롭게 바꿀 수 있어요.</p>
                  <p>중간에 그만두면 남은 만큼 돌려드려요. 위약금은 없어요.</p>
                </div>
                <DetailDialog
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
                <h2 className={HEADING}>상담부터 시작해요</h2>
                <p className={LEAD}>
                  상담에서 지금 기력과 배우고 싶은 것, 수업 가능한 시간을 듣고 잘 맞는 사범님을 연결해 드려요.
                </p>
                <p className='mt-4 text-lg leading-8 text-stone-600'>신청하면 전화로 연락드려요.</p>
                <p className='mt-4 text-lg leading-8 text-stone-600'>초보부터 인터넷 9단까지 배울 수 있어요.</p>
              </div>

              <ConsultForm />
            </div>
          </section>
        </LessonChoiceProvider>
      </main>

      <footer className='border-t border-stone-200 px-6 py-10'>
        <div className={`${CONTAINER} flex flex-wrap justify-between gap-3 text-sm text-stone-600`}>
          <span className='font-serif-kr font-bold text-stone-900'>다음 한 수</span>
          <div className='flex flex-wrap items-center gap-4'>
            {/* 복기실은 홈에서 알리지 않는다. 방을 만들 수 있는 사람(사범님)에게만 진입을 보여 준다 */}
            {canCreateRoom && <CreateRoomDialog compact />}
            <span>hansu.app</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
