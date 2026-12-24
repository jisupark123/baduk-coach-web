'use client';

import { Trash2 } from 'lucide-react';

import { LIMITS, type ReportScene, type ReportVariation } from '@/features/reports/content';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

type SceneEditorProps = {
  scene: ReportScene;
  order: number;
  activeVariationId: string | null;
  textareaClassName: string;
  onChange: (patch: Partial<ReportScene>) => void;
  onRemove: () => void;
  /** 판을 이 장면으로 옮긴다 */
  onShow: () => void;
  onAddVariation: (fromMove: number) => void;
  onEditVariation: (variationId: string) => void;
  onChangeVariation: (variationId: string, patch: Partial<ReportVariation>) => void;
};

/** 장면 하나의 설명과 참고도 */
export function SceneEditor({
  scene,
  order,
  activeVariationId,
  textareaClassName,
  onChange,
  onRemove,
  onShow,
  onAddVariation,
  onEditVariation,
  onChangeVariation,
}: SceneEditorProps) {
  const { moveNumber, title, comment, variations } = scene;
  const name = `장면 ${order}`;
  const isFull = variations.length >= LIMITS.variations;

  const removeScene = () => {
    const isEmpty = !title && !comment && variations.length === 0;

    if (isEmpty || window.confirm(`${name}의 설명과 참고도를 지울까요?`)) onRemove();
  };

  return (
    <article aria-label={name} className='flex flex-col gap-4 rounded-xl border border-stone-200 bg-white p-5'>
      <div className='flex items-center gap-2'>
        <h3 className='mr-auto font-bold'>
          {name} <span className='font-normal text-stone-600'>실전 {moveNumber}수</span>
        </h3>
        <Button variant='outline' size='sm' onClick={onShow}>
          판에서 보기
        </Button>
        <Button variant='ghost' size='icon-sm' aria-label={`${name} 지우기`} onClick={removeScene}>
          <Trash2 />
        </Button>
      </div>

      <Input
        aria-label={`${name} 제목`}
        placeholder='장면 제목 (선택)'
        value={title}
        maxLength={LIMITS.sceneTitle}
        onChange={(event) => onChange({ title: event.target.value })}
        className='border-stone-300 bg-white dark:bg-white'
      />
      <textarea
        aria-label={`${name} 설명`}
        placeholder='이 장면이 왜 중요한지, 무엇을 놓쳤는지 적어 주세요'
        rows={5}
        value={comment}
        maxLength={LIMITS.comment}
        onChange={(event) => onChange({ comment: event.target.value })}
        className={textareaClassName}
      />

      {variations.map((variation, index) => {
        const variationName = `참고도 ${index + 1}`;
        const isActive = variation.id === activeVariationId;

        return (
          <div key={variation.id} className='flex flex-col gap-3 border-t border-stone-200 pt-4'>
            <div className='flex items-center gap-2'>
              <h4 className='mr-auto text-sm font-bold'>
                {variationName}{' '}
                <span className='font-normal text-stone-600'>
                  실전 {variation.fromMove}수 다음부터 {variation.moves.length}수
                </span>
              </h4>
              <Button
                variant='outline'
                size='sm'
                disabled={isActive}
                aria-label={`${name} ${variationName} 놓기`}
                onClick={() => onEditVariation(variation.id)}
              >
                {isActive ? '놓는 중' : '판에서 놓기'}
              </Button>
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label={`${name} ${variationName} 지우기`}
                onClick={() => {
                  if (variation.moves.length > 0 && !window.confirm(`${variationName}을 지울까요?`)) return;

                  onChange({ variations: variations.filter(({ id }) => id !== variation.id) });
                }}
              >
                <Trash2 />
              </Button>
            </div>
            <textarea
              aria-label={`${name} ${variationName} 설명`}
              placeholder='참고도 설명 (선택)'
              rows={2}
              value={variation.comment}
              maxLength={LIMITS.comment}
              onChange={(event) => onChangeVariation(variation.id, { comment: event.target.value })}
              className={textareaClassName}
            />
          </div>
        );
      })}

      <div className='flex flex-wrap items-center gap-2 border-t border-stone-200 pt-4'>
        <span className='text-sm font-bold'>참고도 더하기</span>
        <Button variant='outline' size='sm' disabled={isFull} onClick={() => onAddVariation(moveNumber - 1)}>
          이 수 대신
        </Button>
        <Button variant='outline' size='sm' disabled={isFull} onClick={() => onAddVariation(moveNumber)}>
          이 수 다음
        </Button>
      </div>
    </article>
  );
}
