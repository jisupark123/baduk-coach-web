import { X } from 'lucide-react';

import { ReportBook } from '@/app/reports/[id]/_components/ReportBook';
import { type ReportContent, reportInfoLine } from '@/features/reports/content';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';

type ReportPreviewProps = {
  title: string;
  playerBlack: string;
  playerWhite: string;
  result: string;
  sgf: string;
  content: ReportContent;
};

/** 편집 중인 내용을 저장하지 않고 리포트 상세와 같은 책으로 화면 가득 보여 준다 */
export function ReportPreview({ title, sgf, content, ...players }: ReportPreviewProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button data-testid='report-preview' variant='outline' size='sm'>
          미리보기
        </Button>
      </DialogTrigger>
      <DialogContent
        data-testid='report-preview-view'
        data-theme='light'
        aria-describedby={undefined}
        showCloseButton={false}
        // 책 안의 링크를 누르면 편집 화면을 떠나 저장하지 않은 내용이 사라진다
        onClickCapture={(event) => {
          if (event.target instanceof Element && event.target.closest('a')) event.preventDefault();
        }}
        className='inset-0 block max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-none border-0 bg-stone-200 p-0 font-sans-kr break-keep text-stone-900 sm:max-w-none'
      >
        <header className='px-4 py-5 sm:px-6'>
          <div className='mx-auto flex max-w-7xl items-center justify-between gap-4'>
            <DialogTitle className='text-base font-bold'>미리보기</DialogTitle>
            <DialogClose asChild>
              <Button data-testid='report-preview-close' variant='outline' size='sm'>
                <X />
                닫기
              </Button>
            </DialogClose>
          </div>
        </header>
        <div className='px-3 pb-6 sm:px-6 xl:px-1'>
          <ReportBook title={title} info={reportInfoLine(players)} sgf={sgf} content={content} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
