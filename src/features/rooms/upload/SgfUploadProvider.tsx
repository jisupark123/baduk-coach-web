'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';

import { rejectSgfUpload, submitSgfUpload } from '@/features/rooms/api/upload-actions';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { SGF_ERROR_MESSAGE, validateSgf } from '@/features/rooms/sgf';
import { loadSgfIntoRoom, SGF_LOAD_ERROR_MESSAGE } from '@/features/rooms/upload/load-sgf';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';

type SgfUploadValue = {
  /** 잠금 상태에서 방장이 아니면 올릴 수 없다 */
  canUpload: boolean;
  isBusy: boolean;
  /** 파일 탐색기 열기 */
  pickFile: () => void;
  /** 드롭된 파일 처리 */
  handleFile: (file: File) => void;
};

const SgfUploadContext = createContext<SgfUploadValue | null>(null);

type Phase = { kind: 'idle' } | { kind: 'confirming'; file: File; content: string } | { kind: 'submitting' };

/**
 * SGF 업로드 경로를 한 곳에 모은다.
 *
 * 반상이 항상 그려지므로 드롭존은 화면을 차지하지 않는다 — 대신 **반상 전체가 드롭 영역**이고
 * 사이드바 버튼이 같은 동작을 한다. 두 진입점이 같은 상태를 공유해야 확인창이 두 번 뜨지 않는다.
 *
 * 방장이 아니면 업로드는 **항상 방장 승인**을 거친다. 방장 본인은 자기에게 승인받을 이유가
 * 없으므로 대신 되돌릴 수 없는 교체를 확인창으로 한 번 묻는다.
 */
export function SgfUploadProvider({
  boardSize,
  hasExistingGame,
  children,
}: {
  boardSize: number;
  hasExistingGame: boolean;
  children: ReactNode;
}) {
  // 잠금 · 방장은 실시간 상태에서 읽는다. 방장이 잠그면 그 즉시 업로드 버튼이 닫혀야 한다
  const { roomId, isOwner, isOffline, canPlay: canUpload } = useRoomState();
  const inputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [, startTransition] = useTransition();

  const submit = useCallback(
    (fileName: string, content: string, selfApprove: boolean) => {
      setPhase({ kind: 'submitting' });

      startTransition(async () => {
        const result = await submitSgfUpload(roomId, fileName, content);

        if (!result.ok) {
          toast.error(
            result.error === 'already_pending'
              ? '이미 검토 중인 요청이 있습니다. 처리된 뒤에 다시 시도해 주세요.'
              : '업로드에 실패했습니다. 다시 시도해 주세요.',
          );
          setPhase({ kind: 'idle' });

          return;
        }

        if (selfApprove) {
          // 방장 본인 업로드 — 확인창을 이미 거쳤으므로 그대로 승인 · 적재한다
          const loaded = await loadSgfIntoRoom({ roomId, requestId: result.requestId, boardSize });

          if (loaded.ok) {
            toast.success(`${fileName} 을 불러왔습니다. (${loaded.total}수)`);
          } else {
            // 적재하지 못한 요청을 pending 으로 남기면 다음 업로드가 막힌다
            await rejectSgfUpload(roomId, result.requestId);
            toast.error(SGF_LOAD_ERROR_MESSAGE[loaded.error]);
          }
        } else {
          toast.info('방장이 새 기보 승인 여부를 검토 중입니다…');
        }

        setPhase({ kind: 'idle' });
      });
    },
    [roomId, boardSize],
  );

  const handleFile = useCallback(
    (file: File) => {
      if (!canUpload) {
        toast.error(
          isOffline ? '오프라인 상태에서는 올릴 수 없습니다.' : '방장이 제어권을 잠갔습니다. 지금은 올릴 수 없습니다.',
        );

        return;
      }

      void file.text().then((content) => {
        const invalid = validateSgf(file.name, content);

        if (invalid) {
          toast.error(SGF_ERROR_MESSAGE[invalid]);

          return;
        }

        if (isOwner) {
          setPhase({ kind: 'confirming', file, content });

          return;
        }

        submit(file.name, content, false);
      });
    },
    [canUpload, isOffline, isOwner, submit],
  );

  const value = useMemo<SgfUploadValue>(
    () => ({
      canUpload,
      isBusy: phase.kind === 'submitting',
      pickFile: () => inputRef.current?.click(),
      handleFile,
    }),
    [canUpload, phase.kind, handleFile],
  );

  return (
    <SgfUploadContext.Provider value={value}>
      {children}

      <input
        ref={inputRef}
        type='file'
        accept='.sgf'
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];

          if (file) handleFile(file);
          event.target.value = ''; // 같은 파일을 다시 골라도 change 가 뜨도록
        }}
      />

      {phase.kind === 'confirming' && (
        <Dialog open>
          <DialogContent showCloseButton={false} className='sm:max-w-lg'>
            <DialogHeader>
              <DialogTitle>새 기보를 불러올까요?</DialogTitle>
              <DialogDescription>올린 파일로 이 복기실의 기보를 설정합니다.</DialogDescription>
            </DialogHeader>

            <div className='flex flex-col gap-1 rounded-lg border border-border bg-muted/40 p-3'>
              <span className='text-xs text-muted-foreground'>파일명</span>
              <span className='font-mono text-sm break-all'>{phase.file.name}</span>
            </div>

            {hasExistingGame && (
              <p className='text-sm text-amber-500'>현재 복기가 중단되고 새 파일로 대체됩니다. 되돌릴 수 없습니다.</p>
            )}

            <DialogFooter>
              <Button variant='outline' onClick={() => setPhase({ kind: 'idle' })}>
                취소
              </Button>
              <Button
                className='bg-sky-500 text-white hover:bg-sky-600'
                onClick={() => submit(phase.file.name, phase.content, true)}
              >
                불러오기
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </SgfUploadContext.Provider>
  );
}

export function useSgfUpload() {
  const value = useContext(SgfUploadContext);

  if (!value) throw new Error('useSgfUpload 는 SgfUploadProvider 안에서만 쓸 수 있습니다.');

  return value;
}
