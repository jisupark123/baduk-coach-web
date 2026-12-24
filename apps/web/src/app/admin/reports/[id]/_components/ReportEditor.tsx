'use client';

import { type ReactNode, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import type { Coordinate } from '@dodagames/go';
import { ArrowLeft, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Plus, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';

import { SceneEditor } from '@/app/admin/reports/[id]/_components/SceneEditor';
import { reportResult, settle } from '@/app/admin/reports/_components/errors';
import { saveReport, setReportPublished } from '@/features/reports/api/actions';
import type { Report } from '@/features/reports/api/queries';
import { ReportBoard } from '@/features/reports/components/ReportBoard';
import { LIMITS, type ReportScene, type ReportVariation } from '@/features/reports/content';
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

/** 리포트 편집 화면. 왼쪽 판에서 장면과 참고도를 만들고, 오른쪽에 글을 쓴다 */
export function ReportEditor({ report }: { report: Report }) {
  const history = useMemo(() => parseReportGame(report.sgf), [report.sgf]);
  const canHover = useCanHover();
  const [draft, setDraft] = useState(() => toInput(report));
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(toInput(report)));
  const [isPublished, setPublished] = useState(report.isPublished);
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

  const goTo = (index: number) => {
    setActiveVariationId(null);
    setViewIndex(Math.max(0, Math.min(index, history.lastIndex)));
  };

  const hasSceneHere = content.scenes.some(({ moveNumber }) => moveNumber === viewIndex);
  const canAddScene = viewIndex > 0 && !hasSceneHere && content.scenes.length < LIMITS.scenes;

  const addScene = () => {
    const scene: ReportScene = {
      id: crypto.randomUUID(),
      moveNumber: viewIndex,
      title: '',
      comment: '',
      variations: [],
    };

    setContent({ scenes: [...content.scenes, scene].sort((a, b) => a.moveNumber - b.moveNumber) });
  };

  const addVariation = (scene: ReportScene, fromMove: number) => {
    const id = crypto.randomUUID();

    updateScene(scene.id, (current) => ({
      ...current,
      variations: [...current.variations, { id, fromMove, moves: [], comment: '' }],
    }));
    setViewIndex(scene.moveNumber);
    editVariation(id);
  };

  const playOnBoard = (coord: Coordinate) => {
    if (!activeVariation || !line || activeVariation.moves.length >= LIMITS.moves) return;

    const move = nextVariationMove(line, coord);

    if (move) updateVariation(activeVariation.id, { moves: [...activeVariation.moves, move] });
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
      const next = !isPublished;

      // 공개할 때는 지금 쓴 내용이 올라가야 한다
      if (next && isDirty && !(await save())) return;
      if (!reportResult(await settle(setReportPublished(report.id, next)))) return;

      setPublished(next);
      toast.success(next ? '홈에 공개했어요.' : '초안으로 돌렸어요.');
    });

  const textInput = (key: 'title' | 'playerBlack' | 'playerWhite' | 'result', maxLength: number) => (
    <Input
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
          <p role='status' className='mr-auto text-sm text-stone-600'>
            {isPublished ? '공개 중' : '초안'} · {isDirty ? '저장하지 않은 내용이 있어요' : '저장됨'}
          </p>
          <Button asChild variant='outline' size='sm'>
            <Link href={`/reports/${report.id}`} target='_blank'>
              저장한 리포트 보기
            </Link>
          </Button>
          <Button variant='outline' size='sm' disabled={isPending} onClick={handlePublish}>
            {isPublished ? '초안으로 돌리기' : '홈에 공개하기'}
          </Button>
          <Button size='sm' disabled={isPending || !isDirty} onClick={handleSave}>
            저장
          </Button>
        </div>
      </header>

      <main className='mx-auto grid max-w-7xl gap-10 px-6 py-8 lg:grid-cols-2'>
        <h1 className='sr-only'>리포트 편집</h1>

        <section
          ref={boardRef}
          aria-label='바둑판'
          className='flex scroll-mt-28 flex-col gap-4 self-start lg:sticky lg:top-20 lg:scroll-mt-20'
        >
          <div data-testid='board-stage' className='w-full max-w-[calc(100svh-14rem)] self-center'>
            {line ? (
              <ReportBoard
                board={line.board}
                numbered={line.sequence}
                label='참고도를 놓는 바둑판'
                onSelect={playOnBoard}
                hoverPreview={canHover ? line.turn : null}
              />
            ) : (
              <ReportBoard
                board={history.boardAt(viewIndex)}
                lastMove={history.moves[viewIndex - 1] ?? null}
                label={`실전 ${viewIndex}수까지 둔 바둑판`}
              />
            )}
          </div>

          {activeVariation && line ? (
            <div className='flex flex-wrap items-center gap-3 rounded-xl border border-emerald-800 bg-white p-4'>
              <p className='mr-auto'>
                <span className='font-bold'>참고도를 놓는 중</span>{' '}
                <span data-testid='variation-count'>{activeVariation.moves.length}수</span>
              </p>
              <Button
                variant='outline'
                size='sm'
                disabled={activeVariation.moves.length === 0}
                onClick={() => updateVariation(activeVariation.id, { moves: activeVariation.moves.slice(0, -1) })}
              >
                <Undo2 />한 수 무르기
              </Button>
              <Button size='sm' onClick={() => setActiveVariationId(null)}>
                다 놓았어요
              </Button>
            </div>
          ) : (
            <div className='flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4'>
              <div className='flex items-center gap-1'>
                <Button variant='ghost' size='icon' aria-label='처음으로' onClick={() => goTo(0)}>
                  <ChevronFirst />
                </Button>
                <Button variant='ghost' size='icon' aria-label='한 수 뒤로' onClick={() => goTo(viewIndex - 1)}>
                  <ChevronLeft />
                </Button>
                <input
                  type='range'
                  aria-label='수순'
                  min={0}
                  max={history.lastIndex}
                  value={viewIndex}
                  onChange={(event) => goTo(Number(event.target.value))}
                  className='min-w-0 flex-1 accent-emerald-800'
                />
                <Button variant='ghost' size='icon' aria-label='한 수 앞으로' onClick={() => goTo(viewIndex + 1)}>
                  <ChevronRight />
                </Button>
                <Button variant='ghost' size='icon' aria-label='마지막으로' onClick={() => goTo(history.lastIndex)}>
                  <ChevronLast />
                </Button>
              </div>
              <div className='flex flex-wrap items-center justify-between gap-3'>
                <p data-testid='sequence-counter' className='text-sm text-stone-600'>
                  {viewIndex}/{history.lastIndex}
                </p>
                <Button size='sm' disabled={!canAddScene} onClick={addScene}>
                  <Plus />
                  {hasSceneHere ? '이미 넣은 장면' : '이 장면 넣기'}
                </Button>
              </div>
            </div>
          )}
        </section>

        <div className='flex min-w-0 flex-col gap-10'>
          <section className='flex flex-col gap-4'>
            <h2 className='text-xl font-bold'>기본 정보</h2>
            <Field label='제목'>{textInput('title', LIMITS.title)}</Field>
            <div className='grid gap-4 sm:grid-cols-3'>
              <Field label='흑'>{textInput('playerBlack', LIMITS.player)}</Field>
              <Field label='백'>{textInput('playerWhite', LIMITS.player)}</Field>
              <Field label='결과'>{textInput('result', LIMITS.player)}</Field>
            </div>
            <p className='text-sm leading-6 text-stone-600'>
              공개하면 누구나 볼 수 있어요. 실명 대신 “학생”, “7급”처럼 적어 주세요.
            </p>
          </section>

          <section className='flex flex-col gap-4'>
            <h2 className='text-xl font-bold'>중요한 장면</h2>
            {content.scenes.length === 0 && (
              <p className='rounded-xl border border-dashed border-stone-300 p-6 leading-7 text-stone-600'>
                판에서 보여 줄 수까지 넘긴 뒤 “이 장면 넣기”를 누르세요.
              </p>
            )}
            {content.scenes.map((scene, index) => (
              <SceneEditor
                key={scene.id}
                scene={scene}
                order={index + 1}
                activeVariationId={activeVariationId}
                textareaClassName={TEXTAREA}
                onChange={(patch) => updateScene(scene.id, (current) => ({ ...current, ...patch }))}
                onRemove={() => {
                  setActiveVariationId(null);
                  setContent({ scenes: content.scenes.filter(({ id }) => id !== scene.id) });
                }}
                onShow={() => {
                  goTo(scene.moveNumber);
                  revealBoard();
                }}
                onAddVariation={(fromMove) => addVariation(scene, fromMove)}
                onEditVariation={editVariation}
                onChangeVariation={updateVariation}
              />
            ))}
          </section>

          <section className='flex flex-col gap-4'>
            <h2 className='text-xl font-bold'>마무리</h2>
            <Field label='총평'>
              <textarea
                rows={6}
                value={content.summary}
                maxLength={LIMITS.longText}
                onChange={(event) => setContent({ summary: event.target.value })}
                className={TEXTAREA}
              />
            </Field>
            <Field label='공부 방향'>
              <textarea
                rows={6}
                value={content.studyPlan}
                maxLength={LIMITS.longText}
                onChange={(event) => setContent({ studyPlan: event.target.value })}
                className={TEXTAREA}
              />
            </Field>
          </section>
        </div>
      </main>
    </>
  );
}
