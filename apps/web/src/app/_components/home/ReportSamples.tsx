'use client';

import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';

import { ReportPaper } from '@/app/_components/home/ReportPaper';
import { track } from '@/features/analytics/track';
import type { ReportSample } from '@/features/reports/api/queries';
import { cn } from '@/shared/utils/css';
import { reportPath } from '@/shared/utils/paths';

// 바둑 엔진은 여기서만 쓴다 — 홈을 여는 속도에 영향을 주지 않게 판만 나중에 불러온다
const SampleBoard = dynamic(() => import('@/app/_components/home/SampleBoard').then((module) => module.SampleBoard), {
  ssr: false,
  loading: () => <div className='aspect-square w-full bg-stone-200' />,
});

/** 견본을 고르면 그 리포트의 장면 하나를 종이에 펼쳐 보여 준다 */
export function ReportSamples({ samples }: { samples: readonly ReportSample[] }) {
  const [selectedId, setSelectedId] = useState(samples[0].id);
  // 화면이 갱신되며 고른 견본이 사라지면 첫 견본을 보여 준다
  const { id, title, sgf, scene } = samples.find((sample) => sample.id === selectedId) ?? samples[0];
  const variation = scene.variations.at(0);

  return (
    <div className='mt-12 grid items-start gap-8 lg:grid-cols-4'>
      <div>
        <h3 className='font-bold'>리포트 미리보기</h3>
        <ul className='mt-3 flex flex-col gap-2.5'>
          {samples.map((sample) => {
            const isSelected = sample.id === id;

            return (
              <li key={sample.id}>
                <button
                  type='button'
                  data-testid={`report-sample-${sample.id}`}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setSelectedId(sample.id);
                    track({ kind: 'report_sample_selected', props: { report_id: sample.id } });
                  }}
                  className={cn(
                    'w-full cursor-pointer rounded-xl border px-4 py-3.5 text-left font-serif-kr text-lg leading-7 font-bold wrap-anywhere outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                    isSelected
                      ? 'border-emerald-800 bg-white text-stone-900'
                      : 'border-stone-300 text-stone-600 hover:bg-white',
                  )}
                >
                  {sample.title}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className='min-w-0 lg:col-span-3'>
        <ReportPaper title={title}>
          <div className='grid gap-8 md:grid-cols-2'>
            <SampleBoard
              key={id}
              sgf={sgf}
              moveNumber={scene.moveNumber}
              label={`중요한 장면, ${scene.moveNumber}수까지 둔 바둑판`}
            />
            <div className='min-w-0'>
              <h4 className='font-serif-kr text-xl leading-snug font-bold'>{scene.moveNumber}수</h4>
              <p className='mt-3 line-clamp-5 leading-7 wrap-anywhere whitespace-pre-line text-stone-700'>
                {scene.comment}
              </p>
              {variation && (
                <div
                  data-testid='report-sample-variation'
                  className='mt-6 grid grid-cols-2 gap-4 border-t border-stone-200 pt-6'
                >
                  <SampleBoard
                    key={id}
                    sgf={sgf}
                    moveNumber={scene.moveNumber}
                    variation={variation}
                    label={`중요한 장면의 참고도, ${variation.moves.length}수`}
                  />
                  <div className='min-w-0'>
                    <h4 className='font-bold text-emerald-800'>참고도</h4>
                    <p className='mt-1 line-clamp-6 text-sm leading-6 wrap-anywhere whitespace-pre-line text-stone-700'>
                      {variation.comment || '이렇게 두면 좋았을 수순이에요.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className='mt-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-stone-200 pt-4'>
            <p className='text-stone-600'>이어서 총평과 공부 방향이 있어요.</p>
            <Link
              href={reportPath(id)}
              className='flex min-h-11 items-center gap-2 font-bold text-emerald-800 hover:underline'
            >
              <span className='sr-only'>{title} </span>
              리포트 전체 보기
              <ArrowRight aria-hidden className='size-4 shrink-0' />
            </Link>
          </div>
        </ReportPaper>
      </div>
    </div>
  );
}
