'use client';

import { useRef, useState, useTransition } from 'react';
import { FileText, Grid3x3, Hourglass, Upload } from 'lucide-react';

import { approveSgfUpload, submitSgfUpload } from '@/features/rooms/api/upload-actions';
import { SGF_ERROR_MESSAGE, validateSgf } from '@/features/rooms/sgf';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { cn } from '@/shared/utils/css';

type SgfDropZoneProps = {
  roomId: string;
  boardSize: number;
  /** 잠금 상태에서 방장이 아니면 업로드를 시도할 수 없다 */
  canUpload: boolean;
  /** 방장은 승인 없이 바로 적용한다 — 대신 본인에게만 확인창을 띄운다 */
  isOwner: boolean;
  /** 이미 기보가 올라와 있는 방인지 — 확인창 문구가 달라진다 */
  hasExistingGame: boolean;
};

type Phase =
  | { kind: 'idle' }
  | { kind: 'confirming'; file: File; content: string }
  | { kind: 'submitting' }
  | { kind: 'pending'; fileName: string }
  | { kind: 'applied'; fileName: string }
  | { kind: 'empty-board' };

/**
 * 복기방 Empty State — SGF 드롭존.
 *
 * 방을 먼저 만들고 기보는 방 안에서 올린다. 드래그 앤 드롭 · 파일 선택 두 경로를 받고,
 * 보조 경로로 "빈 판으로 시작"을 둔다.
 */
export function SgfDropZone({ roomId, boardSize, canUpload, isOwner, hasExistingGame }: SgfDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  // dragenter/dragleave 가 자식 요소마다 발생하므로 깊이를 세어야 깜빡이지 않는다
  const dragDepth = useRef(0);

  const [isDragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [, startTransition] = useTransition();

  const submit = (fileName: string, content: string, selfApprove: boolean) => {
    setPhase({ kind: 'submitting' });

    startTransition(async () => {
      const result = await submitSgfUpload(roomId, fileName, content);

      if (!result.ok) {
        setError(
          result.error === 'already_pending'
            ? '이미 검토 중인 요청이 있습니다. 처리된 뒤에 다시 시도해 주세요.'
            : '업로드에 실패했습니다. 다시 시도해 주세요.',
        );
        setPhase({ kind: 'idle' });

        return;
      }

      if (!selfApprove) {
        setPhase({ kind: 'pending', fileName });

        return;
      }

      // 방장 본인 업로드 — 확인창을 이미 거쳤으므로 그대로 승인 처리한다
      await approveSgfUpload(roomId, result.requestId);
      setPhase({ kind: 'applied', fileName });
    });
  };

  const handleFile = async (file: File) => {
    setError(null);

    const content = await file.text();
    const invalid = validateSgf(file.name, content);

    if (invalid) {
      setError(SGF_ERROR_MESSAGE[invalid]);

      return;
    }

    // 방장은 자기 자신에게 승인받을 이유가 없다. 대신 되돌릴 수 없는 교체를 한 번 확인시킨다.
    if (isOwner) {
      setPhase({ kind: 'confirming', file, content });

      return;
    }

    submit(file.name, content, false);
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragOver(false);

    const file = event.dataTransfer.files[0];

    if (file) void handleFile(file);
  };

  if (phase.kind === 'confirming') {
    const { file, content } = phase;

    return (
      <Dialog open>
        <DialogContent showCloseButton={false} className='sm:max-w-lg'>
          <DialogHeader>
            <DialogTitle>새 기보를 불러올까요?</DialogTitle>
            <DialogDescription>올린 파일로 이 복기실의 기보를 설정합니다.</DialogDescription>
          </DialogHeader>

          <div className='flex flex-col gap-1 rounded-lg border border-border bg-muted/40 p-3'>
            <span className='text-xs text-muted-foreground'>파일명</span>
            <span className='font-mono text-sm break-all'>{file.name}</span>
          </div>

          {hasExistingGame && (
            <p className='text-sm text-amber-500'>현재 복기가 중단되고 새 파일로 대체됩니다. 되돌릴 수 없습니다.</p>
          )}

          <DialogFooter>
            <Button variant='outline' onClick={() => setPhase({ kind: 'idle' })}>
              취소
            </Button>
            <Button className='bg-sky-500 text-white hover:bg-sky-600' onClick={() => submit(file.name, content, true)}>
              불러오기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  if (phase.kind === 'pending') {
    return (
      <div className='flex flex-col items-center gap-4 text-center'>
        <span className='flex size-20 items-center justify-center rounded-full bg-muted'>
          <Hourglass className='size-9 text-muted-foreground' />
        </span>
        <div className='flex flex-col gap-1'>
          <h2 className='text-xl font-bold'>방장이 새 기보 승인 여부를 검토 중입니다…</h2>
          <p className='text-sm text-muted-foreground'>{phase.fileName}</p>
        </div>
      </div>
    );
  }

  if (phase.kind === 'applied') {
    // 반상 렌더링은 M4, SGF 를 board_ops 로 펼치는 것은 M6 에서 이 자리에 들어온다
    return (
      <div className='flex flex-col items-center gap-4 text-center'>
        <span className='flex size-20 items-center justify-center rounded-full bg-sky-500/20'>
          <FileText className='size-9 text-sky-500' />
        </span>
        <div className='flex flex-col gap-1'>
          <h2 className='text-xl font-bold'>새 기보로 전환되었습니다</h2>
          <p className='text-sm text-muted-foreground'>{phase.fileName}</p>
        </div>
      </div>
    );
  }

  if (phase.kind === 'empty-board') {
    // 반상 렌더링과 착수는 M4 에서 이 자리에 들어온다
    return (
      <div className='flex flex-col items-center gap-4 text-center'>
        <span className='flex size-20 items-center justify-center rounded-full bg-muted'>
          <Grid3x3 className='size-9 text-muted-foreground' />
        </span>
        <div className='flex flex-col gap-1'>
          <h2 className='text-xl font-bold'>{boardSize}로 빈 판</h2>
          <p className='text-sm text-muted-foreground'>반상은 메인 수순 동기화와 함께 연결됩니다.</p>
        </div>
        <Button variant='outline' size='sm' onClick={() => setPhase({ kind: 'idle' })}>
          SGF 올리기로 돌아가기
        </Button>
      </div>
    );
  }

  const busy = phase.kind === 'submitting';

  return (
    <div className='flex w-full max-w-2xl flex-col gap-3'>
      <div
        onDragEnter={(event) => {
          event.preventDefault();
          dragDepth.current += 1;
          if (canUpload) setDragOver(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          event.preventDefault();
          dragDepth.current -= 1;
          if (dragDepth.current <= 0) setDragOver(false);
        }}
        onDrop={canUpload ? handleDrop : (event) => event.preventDefault()}
        className={cn(
          'flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed px-8 py-16 text-center transition-colors',
          isDragOver ? 'border-sky-500 bg-sky-950/40' : 'border-border',
          !canUpload && 'opacity-60',
        )}
      >
        <span
          className={cn(
            'flex size-20 items-center justify-center rounded-full transition-colors',
            isDragOver ? 'bg-sky-500/20' : 'bg-muted',
          )}
        >
          {isDragOver ? (
            <FileText className='size-9 text-sky-500' />
          ) : (
            <Upload className='size-9 text-muted-foreground' />
          )}
        </span>

        <div className='flex flex-col gap-1'>
          <h2 className='text-xl font-bold'>{isDragOver ? 'SGF 파일을 놓아주세요' : 'SGF 파일 업로드'}</h2>
          <p className='text-sm text-muted-foreground'>
            {isDragOver ? '파일을 놓으면 바둑판이 로드됩니다' : '드래그 앤 드롭하거나 클릭하여 파일을 선택하세요'}
          </p>
        </div>

        <input
          ref={inputRef}
          type='file'
          accept='.sgf'
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];

            if (file) void handleFile(file);
            event.target.value = ''; // 같은 파일을 다시 골라도 change 가 뜨도록
          }}
        />

        <Button
          size='lg'
          disabled={!canUpload || busy}
          onClick={() => inputRef.current?.click()}
          className='gap-2 bg-sky-500 text-white hover:bg-sky-600'
        >
          <FileText className='size-4' />
          {busy ? '올리는 중…' : '파일 탐색기 열기'}
        </Button>

        {/* 보조 경로 — 기보 없이 빈 판에서 시작 */}
        <button
          type='button'
          disabled={!canUpload || busy}
          onClick={() => setPhase({ kind: 'empty-board' })}
          className='text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50'
        >
          또는 {boardSize}로 빈 판으로 시작 →
        </button>

        <p className='text-xs text-muted-foreground'>지원 형식: .sgf</p>
      </div>

      {!canUpload && (
        <p className='text-center text-xs text-amber-500'>방장이 제어권을 잠갔습니다. 지금은 올릴 수 없습니다.</p>
      )}
      {error && <p className='text-center text-xs text-rose-400'>{error}</p>}
    </div>
  );
}
