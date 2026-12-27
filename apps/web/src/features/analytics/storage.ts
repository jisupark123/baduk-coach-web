/**
 * 브라우저 저장소. 저장소를 막아 둔 브라우저에서는 읽기만 해도 예외가 나므로 모두 여기를 거친다.
 * 저장하지 못하면 이 문서가 살아 있는 동안만 기억한다.
 */
function createStore(open: () => Storage) {
  const memory = new Map<string, string>();

  return {
    get(key: string): string | null {
      try {
        return memory.get(key) ?? open().getItem(key);
      } catch {
        return null;
      }
    },
    set(key: string, value: string) {
      try {
        open().setItem(key, value);
        memory.delete(key);
      } catch {
        memory.set(key, value);
      }
    },
    remove(key: string) {
      memory.delete(key);
      try {
        open().removeItem(key);
      } catch {
        // 저장한 적이 없으니 지울 것도 없다
      }
    },
  };
}

/** 탭을 닫으면 사라진다 */
export const tabStore = createStore(() => window.sessionStorage);
/** 브라우저에 남는다 */
export const browserStore = createStore(() => window.localStorage);
