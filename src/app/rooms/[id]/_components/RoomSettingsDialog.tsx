'use client';

import type { ReactNode } from 'react';
import { LogOut, Upload } from 'lucide-react';

import { useBoardDisplay } from '@/features/rooms/board/BoardDisplayProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { useSgfUpload } from '@/features/rooms/upload/SgfUploadProvider';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import { Separator } from '@/shared/components/ui/separator';
import { Switch } from '@/shared/components/ui/switch';

type RoomSettingsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 방 나가기 확인창을 연다. 이 모달은 그 전에 닫힌다 */
  onExit: () => void;
};

/** 설정 모달의 한 묶음 — 제목(있으면) 아래에 항목을 쌓는다 */
function SettingsSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className='flex flex-col gap-4'>
      {title && <h3 className='text-xs text-muted-foreground'>{title}</h3>}
      {children}
    </section>
  );
}

/** 표시 설정 한 줄 — 보조글이 있으면 이름 아래에 두고, 이름을 눌러도 스위치가 바뀐다 */
function DisplaySwitch({
  id,
  label,
  description,
  checked,
  onCheckedChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className='flex items-center justify-between gap-4'>
      <label htmlFor={id} className='flex cursor-pointer flex-col gap-0.5'>
        <span className='text-sm'>{label}</span>
        {description && <span className='text-xs text-muted-foreground'>{description}</span>}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

/**
 * 방 설정 모달 — 표시 설정 · SGF 업로드 · 방 나가기.
 * 자주 쓰지 않는 동작은 여기에 모은다. 초대 링크 복사 · 제어권 잠금만 사이드바(`RoomSettings`)에 남긴다.
 */
export function RoomSettingsDialog({ open, onOpenChange, onExit }: RoomSettingsDialogProps) {
  const { isOwner } = useRoomState();
  const { canUpload, isBusy: isUploading, pickFile } = useSgfUpload();
  const display = useBoardDisplay();

  const uploadDescription = !canUpload
    ? '지금은 기보를 올릴 수 없습니다.'
    : isOwner
      ? 'SGF 기보를 불러와 이 방의 기보로 설정합니다. 판 위에 파일을 끌어다 놓아도 됩니다.'
      : 'SGF 기보를 올립니다. 방장이 승인하면 이 방의 기보로 설정됩니다.';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-sm'>
        <DialogHeader>
          <DialogTitle>방 설정</DialogTitle>
          <DialogDescription>내 화면에만 적용됩니다.</DialogDescription>
        </DialogHeader>

        {/* 원본 · 놓아보기 표시를 따로 켜고 끈다 */}
        <SettingsSection title='원본 기보'>
          <DisplaySwitch
            id='display-main-sequence-numbers'
            label='수순 표시'
            checked={display.mainSequenceNumbers}
            onCheckedChange={display.setMainSequenceNumbers}
          />
        </SettingsSection>

        <Separator />

        <SettingsSection title='놓아보기'>
          <DisplaySwitch
            id='display-variation-sequence-numbers'
            label='수순 표시'
            checked={display.variationSequenceNumbers}
            onCheckedChange={display.setVariationSequenceNumbers}
          />
          <DisplaySwitch
            id='display-actor-colors'
            label='사용자 구분 테두리 표시'
            checked={display.actorColors}
            onCheckedChange={display.setActorColors}
          />
        </SettingsSection>

        <Separator />

        <SettingsSection title='기보'>
          <div className='flex flex-col gap-1.5'>
            <Button
              variant='outline'
              size='sm'
              disabled={!canUpload || isUploading}
              onClick={() => {
                // 파일 선택 창은 사용자 클릭 안에서 바로 열어야 브라우저가 막지 않는다 — 모달은 그다음 닫는다
                pickFile();
                onOpenChange(false);
              }}
              className='w-full gap-1.5'
            >
              <Upload className='size-3.5' />
              {isUploading ? '올리는 중…' : 'SGF 업로드'}
            </Button>
            <p className='text-xs text-muted-foreground'>{uploadDescription}</p>
          </div>
        </SettingsSection>

        <Separator />

        <SettingsSection>
          {/* 되돌릴 수 없는 동작이라 빨간색으로 구분한다 */}
          <Button
            variant='outline'
            size='sm'
            className='w-full gap-1.5 text-rose-400 hover:text-rose-400'
            onClick={() => {
              onOpenChange(false);
              onExit();
            }}
          >
            <LogOut className='size-3.5' />방 나가기
          </Button>
        </SettingsSection>
      </DialogContent>
    </Dialog>
  );
}
