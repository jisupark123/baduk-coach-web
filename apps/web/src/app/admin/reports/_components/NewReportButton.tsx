'use client';

import { type ChangeEvent, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { reportResult, settle } from '@/app/admin/reports/_components/errors';
import { createReport } from '@/features/reports/api/actions';
import { LIMITS } from '@/features/reports/content';
import { cleanSgf } from '@/features/reports/game';
import { SGF_ERROR_MESSAGE, validateSgf } from '@/features/rooms/sgf';
import { extractRootProperty } from '@/features/rooms/upload/load-sgf';
import { Button } from '@/shared/components/ui/button';

/** 기보 파일의 글자를 읽는다. 국내 대국 사이트의 기보는 EUC-KR 인 것이 있다 */
async function readSgfFile(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('euc-kr').decode(bytes);
  }
}

/** 기보 파일을 골라 초안을 만들고 편집 화면으로 간다 */
export function NewReportButton() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isPending, setPending] = useState(false);

  const create = async (file: File) => {
    const source = await readSgfFile(file);
    const invalid = validateSgf(file.name, source);

    if (invalid) {
      toast.error(SGF_ERROR_MESSAGE[invalid]);

      return;
    }

    const sgf = cleanSgf(source);

    if (!sgf) {
      toast.error('기보를 읽지 못했어요. 둔 수가 있는 SGF 파일인지 확인해 주세요.');

      return;
    }

    const property = (ident: string) => (extractRootProperty(source, ident) ?? '').trim().slice(0, LIMITS.player);
    const result = await settle(
      createReport(
        {
          title:
            file.name
              .replace(/\.sgf$/i, '')
              .trim()
              .slice(0, LIMITS.title) || '새 리포트',
          playerBlack: property('PB'),
          playerWhite: property('PW'),
          result: property('RE'),
        },
        sgf,
      ),
    );

    if (result.ok) router.push(`/admin/reports/${result.id}`);
    else reportResult(result);
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    // 같은 파일을 다시 골라도 change 가 오게 비운다
    event.target.value = '';
    if (!file) return;

    setPending(true);
    void create(file).finally(() => setPending(false));
  };

  return (
    <>
      <input
        ref={inputRef}
        type='file'
        accept='.sgf'
        aria-label='기보 파일'
        className='hidden'
        onChange={handleChange}
      />
      <Button disabled={isPending} onClick={() => inputRef.current?.click()}>
        <Plus />
        {isPending ? '만드는 중' : '기보로 새 리포트 만들기'}
      </Button>
    </>
  );
}
