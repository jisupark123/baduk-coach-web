/** 업로드 확인 · 승인 다이얼로그의 "파일명" 상자. 긴 파일명은 아무 데서나 줄을 바꾼다 */
export function SgfFileName({ fileName }: { fileName: string }) {
  return (
    <div className='flex flex-col gap-1 rounded-lg border border-border bg-muted/40 p-3'>
      <span className='text-xs text-muted-foreground'>파일명</span>
      <span className='font-mono text-sm break-all'>{fileName}</span>
    </div>
  );
}
