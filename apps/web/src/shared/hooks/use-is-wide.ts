import { useSyncExternalStore } from 'react';

const QUERY = '(min-width: 80rem)';

const subscribe = (onChange: () => void) => {
  const mql = window.matchMedia(QUERY);

  mql.addEventListener('change', onChange);

  return () => mql.removeEventListener('change', onChange);
};

const getSnapshot = () => window.matchMedia(QUERY).matches;

/** Tailwind 의 xl 이상으로 넓은 화면인가. 서버에서는 false */
export function useIsWide() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
