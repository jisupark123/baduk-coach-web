import { useSyncExternalStore } from 'react';

const QUERY = '(hover: hover)';

const subscribe = (onChange: () => void) => {
  const mql = window.matchMedia(QUERY);

  mql.addEventListener('change', onChange);

  return () => mql.removeEventListener('change', onChange);
};

const getSnapshot = () => window.matchMedia(QUERY).matches;

/** 마우스처럼 hover 가 가능한 주 입력 장치인가. 터치 기기는 false */
export function useCanHover() {
  return useSyncExternalStore(subscribe, getSnapshot, () => true);
}
