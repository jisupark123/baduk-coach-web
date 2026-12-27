import { cn } from '@/shared/utils/css';

type LogoProps = {
  className?: string;
};

/**
 * 밝은 화면의 로고 — 심볼과 이름. 크기는 글자 크기(`text-2xl` 등)를 따라간다 (docs/marketing/DESIGN_DIRECTION.md "로고")
 *
 * 심볼의 모양을 바꾸면 `app/icon.svg` · `app/favicon.ico` · `app/apple-icon.png` · `public/logo-profile.png` 도 함께 바꾼다.
 */
export function Logo({ className }: LogoProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 align-middle font-serif-kr font-bold whitespace-nowrap text-stone-900',
        className,
      )}
    >
      <svg aria-hidden viewBox='10 6 48 48' width='0.85em' height='0.85em' className='shrink-0'>
        <path
          d='M18 13H51V46'
          fill='none'
          stroke='currentColor'
          strokeWidth='13'
          strokeLinecap='round'
          strokeLinejoin='round'
        />
        <circle cx='19' cy='45' r='9' className='fill-emerald-800' />
      </svg>
      다음 한 수
    </span>
  );
}
