/**
 * phone-access.mjs 의 규칙 해석 단위 테스트(Tailscale 을 부르지 않는다). baduk-coach-web·doda 두 레포의 파일이 같다.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { blockedPorts, phoneAccessWarning, phonesFromStatus } from './phone-access.mjs';

const SELF = '100.64.0.1';
const PHONE = { name: 'phone', ip: '100.64.0.2' };
const rule = (src, first, last = first, extra = {}) => ({
  SrcIPs: [src],
  DstPorts: [{ IP: SELF, Ports: { First: first, Last: last } }],
  ...extra,
});
const blocked = (rules, ports) => blockedPorts(rules, SELF, [PHONE], ports);

describe('phonesFromStatus', () => {
  it('폰만 고르고 MagicDNS 이름과 IPv4 주소를 쓴다', () => {
    const status = {
      Peer: {
        a: { OS: 'iOS', HostName: 'localhost', DNSName: 'my-iphone.example.ts.net.', TailscaleIPs: ['fd7a::2', '100.64.0.2'] },
        b: { OS: 'macOS', HostName: 'mac', DNSName: 'mac.example.ts.net.', TailscaleIPs: ['100.64.0.3'] },
      },
    };

    assert.deepEqual(phonesFromStatus(status), [{ name: 'my-iphone', ip: '100.64.0.2' }]);
    assert.deepEqual(phonesFromStatus(null), []);
  });
});

describe('blockedPorts', () => {
  it('규칙에 없는 포트만 돌려주고, 모두 열렸으면 비어 있다', () => {
    const rules = [rule(PHONE.ip, 443), rule(PHONE.ip, 13000)];

    assert.deepEqual(blocked(rules, [80, 443, 13000]), [{ name: 'phone', ports: [80] }]);
    assert.deepEqual(blocked(rules, [443, 13000]), []);
  });

  it('출발지의 *·CIDR·주소 범위와 포트 범위를 읽는다', () => {
    for (const src of ['*', '100.64.0.0/10', '100.64.0.1-100.64.0.9']) assert.deepEqual(blocked([rule(src, 0, 65_535)], [80]), []);
  });

  it('다른 기기·다른 목적지·TCP 가 아닌 규칙은 세지 않는다', () => {
    const otherTarget = { SrcIPs: [PHONE.ip], DstPorts: [{ IP: '100.64.0.9', Ports: { First: 80, Last: 80 } }] };
    const rules = [rule('100.64.0.3', 80), rule('100.64.1.0/24', 80), otherTarget, rule(PHONE.ip, 80, 80, { IPProto: [17] }), {}];

    assert.deepEqual(blocked(rules, [80]), [{ name: 'phone', ports: [80] }]);
  });
});

describe('phoneAccessWarning', () => {
  it('폰이 없으면 조용하고, 규칙을 읽지 못하면 막혔다고 하지 않는다', () => {
    const status = { Self: { TailscaleIPs: [SELF] }, Peer: { a: { OS: 'android', DNSName: 'phone.', TailscaleIPs: [PHONE.ip] } } };

    assert.equal(phoneAccessWarning('/nonexistent/tailscale', { Peer: {} }, [80]), null);
    assert.match(phoneAccessWarning('/nonexistent/tailscale', status, [80]), /확인하지 못했습니다/);
  });
});
