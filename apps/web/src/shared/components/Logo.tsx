import { cn } from '@/shared/utils/css';

type LogoProps = {
  /** 로고가 놓이는 바탕 */
  theme?: 'light' | 'dark';
  className?: string;
};

/**
 * 로고 — 심볼과 이름. 크기는 글자 크기(`text-2xl` 등)를 따라간다 (docs/marketing/DESIGN_DIRECTION.md "로고")
 *
 * 심볼의 모양을 바꾸면 `app/icon.svg` · `app/favicon.ico` · `app/apple-icon.png` · `public/logo-profile.png` 도 함께 바꾼다.
 */
export function Logo({ theme = 'light', className }: LogoProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 align-middle font-serif-kr font-bold whitespace-nowrap',
        theme === 'light' ? 'text-stone-900' : 'text-stone-100',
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
        <circle cx='19' cy='45' r='9' className={theme === 'light' ? 'fill-emerald-800' : 'fill-emerald-500'} />
      </svg>
      다음 한 수
    </span>
  );
}
