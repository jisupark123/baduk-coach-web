/**
 * 개발 스크립트 공용 네트워크 헬퍼 — 로컬 포트 확인.
 */
import { connect } from 'node:net';

function canConnect(port, host) {
  return new Promise((done) => {
    const socket = connect({ port, host });

    socket.once('connect', () => {
      socket.destroy();
      done(true);
    });
    socket.once('error', () => done(false));
  });
}

/** IPv4·IPv6 루프백 중 하나라도 열려 있으면 사용 중이다(Next 는 localhost 를 ::1 에만 바인딩하기도 한다). */
export async function isPortOpen(port) {
  const results = await Promise.all([canConnect(port, '127.0.0.1'), canConnect(port, '::1')]);

  return results.some(Boolean);
}
