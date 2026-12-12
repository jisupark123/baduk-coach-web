# 일상 운영

명령은 저장소 루트 기준이다. `<ip>` 는 `terraform output public_ip` 값이다.

---

## 배포

```bash
apps/server/deploy/deploy.sh ubuntu@<ip>
```

하는 일:

1. 저장소 루트에서 `pnpm --filter baduk-coach-server build` → `apps/server/dist/server.mjs`
2. VM 임시 경로로 업로드하고 sha256 을 대조한다
3. `/opt/baduk-relay/server.mjs` 를 같은 디렉토리 안 rename 으로 **원자적으로 교체**한다. 직전 파일은 `server.mjs.prev` 로 남긴다
4. `baduk-relay.service` 재시작 → VM 안에서 `http://127.0.0.1:8080/healthz` 를 최대 30초(`HEALTH_TIMEOUT`) 기다린다
5. 실패하면 `server.mjs.prev` 로 되돌리고 재시작한다. 첫 배포라 되돌릴 파일이 없으면 서비스를 멈추고 실패한 파일을 `server.mjs.failed` 로 옮긴다

재시작하는 1~2초 동안 들어온 요청은 Caddy 가 붙잡아 재시도한다(`caddy/Caddyfile` 의 `lb_try_duration`). 이미 열려 있던 WebSocket 은 끊기고, 웹이 다시 연결하거나 Supabase 로 전환한다.

### 배포가 잘 됐는지 확인

```bash
curl -fsS https://relay.example.com/healthz
ssh ubuntu@<ip> 'systemctl status baduk-relay --no-pager; ls -l /opt/baduk-relay'
```

---

## 롤백

직전 배포본이 VM 에 남아 있다. 한 단계만 되돌릴 수 있다.

```bash
ssh ubuntu@<ip> 'sudo cp -p /opt/baduk-relay/server.mjs.prev /opt/baduk-relay/server.mjs.new \
  && sudo mv -f /opt/baduk-relay/server.mjs.new /opt/baduk-relay/server.mjs \
  && sudo systemctl restart baduk-relay'
```

그보다 이전 버전이 필요하면 그 커밋을 체크아웃하고 `deploy.sh` 를 다시 실행한다.

---

## 환경변수 변경

`/etc/baduk-relay/env` 는 **최초 부팅 때 cloud-init 이 한 번 쓰고 끝이다.** `terraform.tfvars` 를 고쳐 `terraform apply` 해도 기존 인스턴스에는 반영되지 않는다(인스턴스가 교체되지 않게 `metadata` 변경을 무시한다 — [gotchas.md](./gotchas.md#terraform-변수를-바꿔도-기존-인스턴스에는-반영되지-않는다)).

방법은 둘 중 하나다.

**A. VM 에서 직접 고친다(빠름)**

```bash
ssh ubuntu@<ip>
sudoedit /etc/baduk-relay/env       # KEY=value 한 줄씩. 따옴표·공백 없이
sudo systemctl restart baduk-relay
```

같은 값을 `terraform.tfvars` 에도 고쳐 둔다. 그래야 인스턴스를 다시 만들 때 옛 값으로 돌아가지 않는다.

**B. 인스턴스를 새로 만든다** — [recovery.md](./recovery.md#인스턴스-재생성). IP 가 바뀐다.

`ALLOWED_ORIGINS` 는 쉼표로 이어 붙인 origin 목록이다(예: `https://example.com,https://www.example.com`). 경로 · 끝 슬래시를 붙이지 않는다.

---

## Caddy 설정 변경 (도메인 등)

원본은 `deploy/caddy/Caddyfile` 이고, 도메인은 `caddy.service` drop-in 의 `SITE_ADDRESS` 로 들어간다. 기존 인스턴스에 반영하려면:

```bash
# Caddyfile 을 바꿨다면
scp apps/server/deploy/caddy/Caddyfile ubuntu@<ip>:/tmp/Caddyfile
ssh ubuntu@<ip> 'sudo install -m 0644 /tmp/Caddyfile /etc/baduk-relay/Caddyfile \
  && sudo install -m 0644 /tmp/Caddyfile /etc/caddy/Caddyfile'

# 도메인을 바꿨다면
ssh ubuntu@<ip> 'sudoedit /etc/systemd/system/caddy.service.d/site-address.conf && sudo systemctl daemon-reload'

# 검증 후 반영
ssh ubuntu@<ip> 'sudo SITE_ADDRESS=relay.example.com caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile \
  && sudo systemctl restart caddy'
```

도메인을 바꾸면 새 이름으로 DNS A 레코드부터 등록한다. `terraform.tfvars` 의 `domain` 도 같이 고쳐 둔다.

---

## OS 업데이트와 재부팅

보안 업데이트는 `unattended-upgrades` 가 매일 자동으로 설치한다. **자동 재부팅은 하지 않는다.** 커널 업데이트 후에는 재부팅이 필요하다는 표시가 남는다.

```bash
ssh ubuntu@<ip> 'cat /var/run/reboot-required 2>/dev/null || echo "재부팅 필요 없음"'
ssh ubuntu@<ip> 'sudo reboot'
```

재부팅하면 Caddy 와 `baduk-relay.service` 가 자동으로 올라온다. iptables 규칙도 `/etc/iptables/rules.v4` 에서 다시 읽힌다. 재부팅 동안 웹은 Supabase 로 전환된다.

---

## Node 버전 올리기

cloud-init 이 NodeSource `node_24.x` 저장소를 등록해 두었으므로 24.x 안의 업데이트는 `unattended-upgrades` 가 아니라 일반 `apt upgrade` 로 들어온다.

```bash
ssh ubuntu@<ip> 'sudo apt-get update && sudo apt-get install -y nodejs && node --version && sudo systemctl restart baduk-relay'
```

메이저 버전을 바꾸려면 `cloud-init.yaml` 의 `setup_24.x` 와 버전 확인(`^v24\.`)을 고치고, 기존 인스턴스에는 VM 에서 NodeSource 설치 스크립트를 새 버전으로 다시 실행한다.

---

## 로그 보기

| 무엇                 | 어디                                                  |
| -------------------- | ----------------------------------------------------- |
| 릴레이 서버          | `journalctl -u baduk-relay`                           |
| Caddy(TLS · 프록시)  | `journalctl -u caddy`                                 |
| 최초 부팅(cloud-init) | `/var/log/cloud-init-output.log`, `/var/log/cloud-init.log` |
| 자동 업데이트        | `/var/log/unattended-upgrades/`                       |

```bash
ssh ubuntu@<ip> 'journalctl -u baduk-relay -n 100 --no-pager'
ssh ubuntu@<ip> 'journalctl -u baduk-relay -f'      # 실시간
```

---

## 서버 접속

```bash
ssh ubuntu@<ip>
```

22 번은 `admin_cidr` 에서만 열려 있다. 내 공인 IP 가 바뀌었으면 `terraform.tfvars` 의 `admin_cidr` 를 고치고 `terraform apply` 한다(Security List 만 바뀐다. plan 에서 인스턴스 교체가 없는지 확인).

---

## 상태 점검 한 번에

```bash
ssh ubuntu@<ip> '
  systemctl is-active baduk-relay caddy
  curl -fsS http://127.0.0.1:8080/healthz && echo " ← healthz"
  free -h; swapon --show; df -h /
  sudo iptables -L INPUT -n --line-numbers | head -20
'
```
