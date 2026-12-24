'use client';

import { useMemo } from 'react';

import { ReportBoard } from '@/features/reports/components/ReportBoard';
import type { ReportScene } from '@/features/reports/content';
import { parseReportGame, playVariation } from '@/features/reports/game';

/** 중요한 장면들. 기보를 읽어 판을 그리므로 클라이언트에서 돈다 */
export function ReportScenes({ sgf, scenes }: { sgf: string; scenes: ReportScene[] }) {
  const history = useMemo(() => parseReportGame(sgf), [sgf]);

  if (!history) return <p className='text-stone-600'>기보를 읽지 못했어요.</p>;

  return (
    <ol className='flex flex-col gap-16'>
      {scenes.map(({ id, moveNumber, title, comment, variations }, index) => {
        const shown = Math.min(moveNumber, history.lastIndex);
        const heading = title || `장면 ${index + 1}`;

        return (
          <li key={id} className='flex flex-col gap-8'>
            <div className='grid gap-6 md:grid-cols-2 md:gap-10'>
              <ReportBoard
                board={history.boardAt(shown)}
                lastMove={history.moves[shown - 1] ?? null}
                label={`${heading}, ${moveNumber}수까지 둔 바둑판`}
              />
              <div>
                <p className='text-sm font-bold text-emerald-800'>실전 {moveNumber}수</p>
                <h3 className='mt-1 font-serif-kr text-2xl leading-snug font-bold'>{heading}</h3>
                <p className='mt-4 text-lg leading-8 whitespace-pre-line text-stone-700'>{comment}</p>
              </div>
            </div>

            {variations.length > 0 && (
              <ul className='grid gap-6 sm:grid-cols-2 md:gap-10'>
                {variations.map((variation, variationIndex) => {
                  const line = playVariation(history, variation);
                  const name = `참고도 ${variationIndex + 1}`;

                  return (
                    <li key={variation.id} className='rounded-2xl border border-stone-200 bg-white p-4 sm:p-5'>
                      <ReportBoard
                        board={line.board}
                        numbered={line.sequence}
                        label={`${heading}의 ${name}, ${line.sequence.moves.length}수`}
                      />
                      <h4 className='mt-4 font-bold'>{name}</h4>
                      {variation.comment && (
                        <p className='mt-1 leading-7 whitespace-pre-line text-stone-700'>{variation.comment}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
