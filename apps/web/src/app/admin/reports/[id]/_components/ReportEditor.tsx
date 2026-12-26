'use client';

import { type ReactNode, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import type { Coordinate } from '@dodagames/go';
import { ArrowLeft, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Plus, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';

import { ReportPreview } from '@/app/admin/reports/[id]/_components/ReportPreview';
import { SceneEditor } from '@/app/admin/reports/[id]/_components/SceneEditor';
import { reportResult, settle } from '@/app/admin/reports/_components/errors';
import { saveReport, setReportPublished } from '@/features/reports/api/actions';
import type { Report } from '@/features/reports/api/queries';
import { type BookTab, BookTabs } from '@/features/reports/components/BookTabs';
import { ReportBoard } from '@/features/reports/components/ReportBoard';
import { isSceneIncomplete, LIMITS, type ReportScene, type ReportVariation } from '@/features/reports/content';
import { nextVariationMove, parseReportGame, playVariation } from '@/features/reports/game';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { useCanHover } from '@/shared/hooks/use-can-hover';

const TEXTAREA =
  'w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base leading-7 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className='flex flex-col gap-1.5'>
      <span className='text-sm font-bold'>{label}</span>
      {children}
    </label>
  );
}

const toInput = ({ title, playerBlack, playerWhite, result, content }: Report) => ({
  title,
  playerBlack,
  playerWhite,
  result,
  content,
});

/** 오른쪽에 펼친 것 — 기본 정보, 지금 판에 놓인 수의 해설, 총평과 공부 방향 */
type Panel = 'info' | 'move' | 'closing';

/** 리포트 편집 화면. 왼쪽 판에서 수를 넘기거나 책갈피를 누르면, 오른쪽에 그 수의 해설이나 리포트 정보가 열린다 */
export function ReportEditor({ report }: { report: Report }) {
  const history = useMemo(() => parseReportGame(report.sgf), [report.sgf]);
  const canHover = useCanHover();
  const [draft, setDraft] = useState(() => toInput(report));
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(toInput(report)));
  const [isPublished, setPublished] = useState(report.isPublished);
  const [panel, setPanel] = useState<Panel>('info');
  const [viewIndex, setViewIndex] = useState(0);
  // 지금 판에서 수를 놓고 있는 참고도. 없으면 판은 원본 수순을 보여 준다
  const [activeVariationId, setActiveVariationId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const boardRef = useRef<HTMLElement>(null);

  const { content } = draft;
  const isDirty = JSON.stringify(draft) !== savedJson;

  useEffect(() => {
    if (!isDirty) return;

    const warn = (event: BeforeUnloadEvent) => event.preventDefault();

    window.addEventListener('beforeunload', warn);

    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  if (!history) {
    return <p className='p-10 text-center'>이 리포트의 기보를 읽지 못했어요.</p>;
  }

  const setContent = (patch: Partial<typeof content>) =>
    setDraft((current) => ({ ...current, content: { ...current.content, ...patch } }));

  const updateScene = (sceneId: string, update: (scene: ReportScene) => ReportScene) =>
    setDraft((current) => ({
      ...current,
      content: {
        ...current.content,
        scenes: current.content.scenes.map((scene) => (scene.id === sceneId ? update(scene) : scene)),
      },
    }));

  const updateVariation = (variationId: string, patch: Partial<ReportVariation>) =>
    setDraft((current) => ({
      ...current,
      content: {
        ...current.content,
        scenes: current.content.scenes.map((scene) => ({
          ...scene,
          variations: scene.variations.map((item) => (item.id === variationId ? { ...item, ...patch } : item)),
        })),
      },
    }));

  const activeVariation = content.scenes
    .flatMap(({ variations }) => variations)
    .find(({ id }) => id === activeVariationId);
  const line = activeVariation && playVariation(history, activeVariation);

  // 휴대폰에서는 판이 글 위쪽에 있어, 글에서 판을 부르면 화면을 판으로 옮긴다
  const revealBoard = () => boardRef.current?.scrollIntoView({ block: 'nearest' });

  const editVariation = (variationId: string) => {
    setActiveVariationId(variationId);
    revealBoard();
  };

  const openPanel = (next: Panel) => {
    setActiveVariationId(null);
    setPanel(next);
  };

  const goTo = (index: number) => {
    openPanel('move');
    setViewIndex(Math.max(0, Math.min(index, history.lastIndex)));
  };

  const { scenes } = content;
  const sceneIndex = scenes.findIndex(({ moveNumber }) => moveNumber === viewIndex);
  const scene = scenes[sceneIndex];
  const isScenesFull = scenes.length >= LIMITS.scenes;

  const tabs: BookTab[] = [
    { name: '기본 정보', testId: 'tab-info' },
    ...scenes.map((item) => ({
      name: `${item.moveNumber}수`,
      testId: `tab-scene-${item.moveNumber}`,
      incomplete: isSceneIncomplete(item),
    })),
    {
      name: '총평',
      testId: 'tab-closing',
      incomplete: !content.summary.trim() || !content.studyPlan.trim(),
    },
  ];
  const closingTab = tabs.length - 1;
  // 해설이 없는 수를 보고 있으면 켜진 책갈피가 없다
  const currentTab = panel === 'info' ? 0 : panel === 'closing' ? closingTab : scene ? sceneIndex + 1 : -1;

  const selectTab = (index: number) => {
    if (index === 0) openPanel('info');
    else if (index === closingTab) openPanel('closing');
    else goTo(scenes[index - 1].moveNumber);
  };

  const addScene = () => {
    const added: ReportScene = {
      id: crypto.randomUUID(),
      moveNumber: viewIndex,
      comment: '',
      variations: [],
    };

    setContent({ scenes: [...scenes, added].sort((a, b) => a.moveNumber - b.moveNumber) });
  };

  const addVariation = (sceneId: string, fromMove: number) => {
    const id = crypto.randomUUID();

    updateScene(sceneId, (current) => ({
      ...current,
      variations: [...current.variations, { id, fromMove, moves: [], comment: '' }],
    }));
    editVariation(id);
  };

  const playOnBoard = (coord: Coordinate) => {
    if (!activeVariation || !line || activeVariation.moves.length >= LIMITS.moves) return;

    const move = nextVariationMove(line, coord);

    if (move) updateVariation(activeVariation.id, { moves: [...activeVariation.moves, move] });
  };

  const undoVariationMove = () => {
    if (activeVariation) updateVariation(activeVariation.id, { moves: activeVariation.moves.slice(0, -1) });
  };

  const save = async (): Promise<boolean> => {
    const saving = draft;

    if (!reportResult(await settle(saveReport(report.id, saving)))) return false;

    // 저장하는 동안 더 쓴 글이 있으면 그대로 "저장 안 됨"으로 남는다
    setSavedJson(JSON.stringify(saving));

    return true;
  };

  const handleSave = () =>
    startTransition(async () => {
      if (await save()) toast.success('저장했어요.');
    });

  const handlePublish = () =>
    startTransition(async () => {
      // 공개할 때는 지금 쓴 내용이 올라가야 한다
      if (isDirty && !(await save())) return;
      if (!reportResult(await settle(setReportPublished(report.id, true)))) return;

      setPublished(true);
      toast.success('홈에 공개했어요.');
    });

  const textInput = (key: 'title' | 'playerBlack' | 'playerWhite' | 'result', maxLength: number) => (
    <Input
      data-testid={`report-${key}`}
      value={draft[key]}
      maxLength={maxLength}
      onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
      className='border-stone-300 bg-white dark:bg-white'
    />
  );

  return (
    <>
      <header className='sticky top-0 z-10 border-b border-stone-200 bg-white'>
        <div className='mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-6 py-3'>
          <Button asChild variant='ghost' size='sm'>
            <Link
              href='/admin/reports'
              onClick={(event) => {
                if (isDirty && !window.confirm('저장하지 않은 내용이 있어요. 나갈까요?')) event.preventDefault();
              }}
            >
              <ArrowLeft />
              목록
            </Link>
          </Button>
          <p
            role='status'
            data-testid='report-status'
            data-published={isPublished}
            data-dirty={isDirty}
            className='mr-auto text-sm text-stone-600'
          >
            {isPublished ? '공개 중' : '초안'} · {isDirty ? '저장하지 않은 내용이 있어요' : '저장됨'}
          </p>
          <ReportPreview {...draft} sgf={report.sgf} />
          {!isPublished && (
            <Button
              data-testid='report-publish'
              variant='outline'
              size='sm'
              disabled={isPending}
              onClick={handlePublish}
            >
              홈에 공개하기
            </Button>
          )}
          <Button data-testid='report-save' size='sm' disabled={isPending || !isDirty} onClick={handleSave}>
            저장
          </Button>
        </div>
      </header>

      <main className='mx-auto grid max-w-7xl gap-10 px-6 py-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]'>
        <h1 className='sr-only'>리포트 편집</h1>

        <section
          ref={boardRef}
          aria-label='바둑판'
          className='flex scroll-mt-28 flex-col gap-4 self-start lg:sticky lg:top-20 lg:scroll-mt-20'
        >
          <div className='flex justify-center'>
            {/* 책갈피가 많아도 판보다 길어지지 않게, 판이 정한 높이 안에서 스크롤한다 */}
            <div className='relative w-9 shrink-0 sm:w-26'>
              <BookTabs
                side='left'
                tabs={tabs}
                current={currentTab}
                onSelect={selectTab}
                className='absolute inset-y-0 right-0 left-0'
              />
            </div>
            <div
              data-testid='board-stage'
              className='relative z-10 max-w-[calc(100svh-14rem)] min-w-0 flex-1 self-start shadow-md'
            >
              {line ? (
                <ReportBoard
                  board={line.board}
                  numbered={line.sequence}
                  label='참고도를 놓는 바둑판'
                  onSelect={playOnBoard}
                  onAltSelect={undoVariationMove}
                  hoverPreview={canHover ? line.turn : null}
                />
              ) : (
                <ReportBoard
                  board={history.boardAt(viewIndex)}
                  lastMove={history.moves[viewIndex - 1] ?? null}
                  label={`${viewIndex}수까지 둔 바둑판`}
                  onSelect={() => goTo(viewIndex + 1)}
                  onAltSelect={() => goTo(viewIndex - 1)}
                />
              )}
            </div>
          </div>

          {activeVariation && line ? (
            <div className='flex flex-wrap items-center gap-3 rounded-xl border border-emerald-800 bg-white p-4'>
              <p className='mr-auto'>
                <span className='font-bold'>참고도를 놓는 중</span>{' '}
                <span>
                  <span data-testid='variation-count'>{activeVariation.moves.length}</span>수
                </span>
              </p>
              <Button
                variant='outline'
                size='sm'
                disabled={activeVariation.moves.length === 0}
                onClick={undoVariationMove}
              >
                <Undo2 />한 수 무르기
              </Button>
              <Button data-testid='variation-done' size='sm' onClick={() => setActiveVariationId(null)}>
                다 놓았어요
              </Button>
            </div>
          ) : (
            <div className='flex items-center gap-1 rounded-xl border border-stone-200 bg-white p-4'>
              <Button
                data-testid='sequence-first'
                variant='ghost'
                size='icon'
                aria-label='처음으로'
                onClick={() => goTo(0)}
              >
                <ChevronFirst />
              </Button>
              <Button
                data-testid='sequence-prev'
                variant='ghost'
                size='icon'
                aria-label='한 수 뒤로'
                onClick={() => goTo(viewIndex - 1)}
              >
                <ChevronLeft />
              </Button>
              <div className='relative flex min-w-0 flex-1 items-center'>
                <input
                  type='range'
                  aria-label='수순'
                  min={0}
                  max={history.lastIndex}
                  value={viewIndex}
                  onChange={(event) => goTo(Number(event.target.value))}
                  className='h-4 w-full min-w-0 accent-emerald-800'
                />
                {/* 해설이 있는 수의 눈금. 막대의 손잡이는 너비가 1rem 이라 양 끝에서 그 절반만큼 안쪽을 오간다 */}
                <div aria-hidden className='pointer-events-none absolute inset-x-2 top-full'>
                  {scenes.map(({ id, moveNumber }) => (
                    <span
                      key={id}
                      className='absolute h-2 w-0.5 -translate-x-1/2 rounded-full bg-emerald-800'
                      style={{ left: `${(moveNumber / history.lastIndex) * 100}%` }}
                    />
                  ))}
                </div>
              </div>
              <Button
                data-testid='sequence-next'
                variant='ghost'
                size='icon'
                aria-label='한 수 앞으로'
                onClick={() => goTo(viewIndex + 1)}
              >
                <ChevronRight />
              </Button>
              <Button
                data-testid='sequence-last'
                variant='ghost'
                size='icon'
                aria-label='마지막으로'
                onClick={() => goTo(history.lastIndex)}
              >
                <ChevronLast />
              </Button>
              {/* 자릿수가 바뀌어도 막대의 길이가 흔들리지 않게 폭을 잡아 둔다 */}
              <p
                data-testid='sequence-counter'
                className='ml-1 shrink-0 text-right text-sm text-stone-600 tabular-nums'
                style={{ minWidth: `${String(history.lastIndex).length * 2 + 1}ch` }}
              >
                {viewIndex}/{history.lastIndex}
              </p>
            </div>
          )}
        </section>

        <div className='min-w-0'>
          {panel === 'info' && (
            <section className='flex flex-col gap-4'>
              <h2 className='text-xl font-bold'>기본 정보</h2>
              <Field label='제목'>{textInput('title', LIMITS.title)}</Field>
              <div className='grid gap-4 sm:grid-cols-3'>
                <Field label='흑'>{textInput('playerBlack', LIMITS.player)}</Field>
                <Field label='백'>{textInput('playerWhite', LIMITS.player)}</Field>
                <Field label='결과'>{textInput('result', LIMITS.player)}</Field>
              </div>
            </section>
          )}

          {panel === 'move' &&
            (scene ? (
              <SceneEditor
                key={scene.id}
                scene={scene}
                activeVariationId={activeVariationId}
                textareaClassName={TEXTAREA}
                onChange={(patch) => updateScene(scene.id, (current) => ({ ...current, ...patch }))}
                onRemove={() => {
                  setActiveVariationId(null);
                  setContent({ scenes: scenes.filter(({ id }) => id !== scene.id) });
                }}
                onAddVariation={(fromMove) => addVariation(scene.id, fromMove)}
                onEditVariation={editVariation}
                onChangeVariation={updateVariation}
              />
            ) : (
              <section className='flex flex-col items-center gap-4 rounded-xl border border-dashed border-stone-300 px-6 py-16 text-center'>
                {isScenesFull && <p className='text-stone-600'>해설은 {LIMITS.scenes}개까지 넣을 수 있어요.</p>}
                <Button data-testid='scene-add' disabled={isScenesFull} onClick={addScene}>
                  <Plus />
                  해설 추가
                </Button>
              </section>
            ))}

          {panel === 'closing' && (
            <section className='flex flex-col gap-4'>
              <h2 className='text-xl font-bold'>총평과 공부 방향</h2>
              <Field label='총평'>
                <textarea
                  rows={6}
                  data-testid='report-summary'
                  value={content.summary}
                  maxLength={LIMITS.longText}
                  onChange={(event) => setContent({ summary: event.target.value })}
                  className={TEXTAREA}
                />
              </Field>
              <Field label='공부 방향'>
                <textarea
                  rows={6}
                  data-testid='report-study-plan'
                  value={content.studyPlan}
                  maxLength={LIMITS.longText}
                  onChange={(event) => setContent({ studyPlan: event.target.value })}
                  className={TEXTAREA}
                />
              </Field>
            </section>
          )}
        </div>
      </main>
    </>
  );
}
