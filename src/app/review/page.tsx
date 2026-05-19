'use client';

import { useMemo } from 'react';
import {
  BasicSequenceManager,
  BasicVariationStrategy,
  Board,
  VariationSequenceEditor,
  standardRuleProcessor,
  useSound,
  useVariationSequenceEditor,
} from '@dodagames/go';
import { DocumentProvider } from '@yorkie-js/react';

import BoardArea from '@/app/review/_components/BoardArea';
import { ReviewSidebar } from '@/app/review/_components/ReviewSidebar';
import type { Presence } from '@/features/review/presence.type';
import { getRandomColor, getRandomName } from '@/features/review/utils';
import { SidebarInset, SidebarProvider } from '@/shared/components/ui/sidebar';

const initialPresence: Presence = {
  cursor: null,
  name: getRandomName(),
  color: getRandomColor(),
};

export default function ReviewPage() {
  const editor = useMemo(
    () =>
      VariationSequenceEditor.create(
        new BasicSequenceManager(new Board(19)),
        standardRuleProcessor,
        new BasicVariationStrategy(),
      ),
    [],
  );

  const {
    currentBoard,
    currentMove,
    currentTurn,
    activeVariation,
    fullVariation,
    baseFullHistory,
    activeHistory,
    isVariationMode,
    select,
    undo,
    redo,
    undoAll,
    redoAll,
    enterVariation,
    exitVariation,
  } = useVariationSequenceEditor(editor);

  return (
    <SidebarProvider className='h-svh overflow-hidden'>
      <DocumentProvider docKey='test' enableDevtools={false} initialPresence={initialPresence}>
        <SidebarInset className='flex flex-1 flex-col items-center justify-center p-8'>
          <BoardArea
            board={currentBoard}
            currentMove={currentMove}
            currentTurn={currentTurn}
            activeVariation={activeVariation}
            isVariationMode={isVariationMode}
            onSelect={select}
            onAltSelect={() => undo(1)}
          />
        </SidebarInset>

        <ReviewSidebar
          currentMoveIndex={isVariationMode ? activeVariation!.moveHistory.length : activeHistory.moveHistory.length}
          totalMoves={isVariationMode ? fullVariation!.moveHistory.length : baseFullHistory.moveHistory.length}
          isVariationMode={isVariationMode}
          onUndo={() => undo(1)}
          onRedo={() => redo(1)}
          onUndoMulti={() => undo(5)}
          onRedoMulti={() => redo(5)}
          onUndoAll={undoAll}
          onRedoAll={redoAll}
          onEnterVariation={enterVariation}
          onExitVariation={exitVariation}
        />
      </DocumentProvider>
    </SidebarProvider>
  );
}
