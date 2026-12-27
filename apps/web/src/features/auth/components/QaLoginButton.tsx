import { Button } from '@/shared/components/ui/button';

/**
 * 로컬 개발용 QA 로그인 버튼 — `/auth/qa-login`(docs/QA.md §1)으로 보낸다.
 * 로그인 페이지가 isQaLoginEnabled 일 때만 렌더링한다(페이지가 열려 있을 때만 보이도록 같은 조건을 쓴다).
 * next/link 대신 <a> 를 쓴다 — 로그인하기 전에 읽어 둔 내 정보가 남지 않게 문서를 새로 연다.
 */
export function QaLoginButton({ next = '/' }: { next?: string }) {
  const href = `/auth/qa-login?${new URLSearchParams({ next }).toString()}`;

  return (
    <Button asChild variant='secondary' size='lg' className='h-12 w-full text-base'>
      <a href={href}>테스트 계정으로 로그인 (QA)</a>
    </Button>
  );
}
