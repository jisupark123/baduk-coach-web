/**
 * `--tailscale`로 연 포트에 폰이 닿을 수 있는지 Tailscale 접근 규칙으로 점검한다. 규칙에 없는 포트는 거절이 아니라 timeout 이 나서,
 * 폰에서는 원인 없이 멈춘 것처럼 보인다. 경고만 하고 띄우기를 막지 않는다.
 *
 * baduk-coach-web·doda 두 레포의 파일이 같다. 고치면 다른 레포도 같이 고친다.
 */
import { execFileSync } from 'node:child_process';
import { BlockList, isIPv4 } from 'node:net';

const NETMAP_TIMEOUT_MS = 5_000;
const PHONE_OS = ['android', 'iOS'];
const TCP = 6;

const ipv4 = (peer) => peer?.TailscaleIPs?.find((ip) => isIPv4(ip)) ?? null;

/** `tailscale status --json` → 폰의 이름과 IPv4 주소. HostName 은 iOS 에서 `localhost`라 MagicDNS 이름을 쓴다. */
export function phonesFromStatus(status) {
  return Object.values(status?.Peer ?? {})
    .filter((peer) => PHONE_OS.includes(peer.OS) && ipv4(peer))
    .map((peer) => ({ name: peer.DNSName?.split('.')[0] || peer.HostName, ip: ipv4(peer) }));
}

/** 규칙의 주소 표기(`*`, 주소, CIDR, `시작-끝`)에 이 IPv4 주소가 드는가 */
function matchesIp(pattern, ip) {
  if (pattern === '*' || pattern === ip) return true;

  const list = new BlockList();
  const [network, prefix] = pattern.split('/');
  const [start, end] = pattern.split('-');

  if (prefix && isIPv4(network)) list.addSubnet(network, Number(prefix));
  else if (end && isIPv4(start) && isIPv4(end)) list.addRange(start, end);

  return list.check(ip);
}

/**
 * 폰마다 규칙이 막는 포트를 찾는다. 막힌 포트가 없는 폰은 뺀다.
 * `rules`는 `tailscale debug netmap`의 PacketFilterRules 다 — 콘솔의 정책을 이 기기 기준으로 푼 것이라 태그·그룹이 이미 주소로 바뀌어 있다.
 */
export function blockedPorts(rules, selfIp, phones, ports) {
  const allows = (rule, phone, port) =>
    (!rule.IPProto?.length || rule.IPProto.includes(TCP)) &&
    (rule.SrcIPs ?? []).some((src) => matchesIp(src, phone.ip)) &&
    (rule.DstPorts ?? []).some(({ IP, Ports }) => matchesIp(IP, selfIp) && Ports.First <= port && port <= Ports.Last);

  return phones
    .map((phone) => ({ name: phone.name, ports: ports.filter((port) => !rules.some((rule) => allows(rule, phone, port))) }))
    .filter((phone) => phone.ports.length > 0);
}

/** 사용자에게 보여 줄 한 줄. 문제가 없으면 null. */
export function phoneAccessWarning(cli, status, ports) {
  const phones = phonesFromStatus(status);

  if (phones.length === 0) return null;

  let rules;

  try {
    // netmap 은 tailnet 전체 정보라 크다. 규칙만 쓰고 출력하지 않는다
    const netmap = execFileSync(cli, ['debug', 'netmap'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: NETMAP_TIMEOUT_MS,
      maxBuffer: 64 * 1024 * 1024,
    });

    rules = JSON.parse(netmap).PacketFilterRules;
  } catch {
    // 아래에서 확인하지 못한 것으로 알린다
  }

  // debug 명령은 출력 형식이 보장되지 않는다. 읽지 못하면 막혔다고 단정하지 않는다
  if (!Array.isArray(rules)) return '폰 접근 규칙을 확인하지 못했습니다(tailscale debug netmap).';

  const blocked = blockedPorts(rules, ipv4(status.Self), phones, ports);

  if (blocked.length === 0) return null;

  const detail = blocked.map((phone) => `${phone.name} → ${phone.ports.join(', ')}`).join(' / ');

  return `접근 규칙에 막힌 포트: ${detail}  (https://login.tailscale.com/admin/acls/file)`;
}
