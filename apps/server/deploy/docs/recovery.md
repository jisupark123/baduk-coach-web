# 장애 대응과 복구

릴레이 서버가 죽어도 웹은 Supabase 경로로 자동 전환되므로 **서비스 자체는 유지된다.** 급하게 고치기보다 원인을 확인하고 차분히 복구한다.

명령은 저장소 루트 기준, `<ip>` 는 `terraform output public_ip` 값이다.

---

## 어디가 문제인지 먼저 가른다

```bash
curl -sv https://relay.example.com/healthz      # 1. 바깥에서
ssh ubuntu@<ip> 'curl -fsS http://127.0.0.1:8080/healthz'   # 2. VM 안에서
```

| 증상                                    | 의심할 곳                                                   |
| --------------------------------------- | ----------------------------------------------------------- |
| SSH 도 안 된다                          | 인스턴스 정지 · 회수 · 내 IP 변경(`admin_cidr`) — 아래 "인스턴스가 사라졌거나 멈췄을 때" |
| SSH 는 되는데 VM 안 healthz 실패        | 릴레이 서버 — 아래 "서버가 죽었을 때"                       |
| VM 안 healthz 는 되는데 바깥에서 실패   | Caddy · 인증서 · iptables · DNS — 아래 "인증서 · 연결 문제" |
| 바깥 healthz 는 되는데 웹이 연결 못 함  | `ALLOWED_ORIGINS` 에 웹 origin 이 빠졌는지 확인              |

---

## 서버가 죽었을 때

```bash
ssh ubuntu@<ip>
systemctl status next-hansu-relay --no-pager
journalctl -u next-hansu-relay -n 200 --no-pager
```

- `Condition: start condition unmet` / `ConditionPathExists=... was not met` — 실행 파일이 없다. 첫 배포 전이거나 첫 배포가 실패해 `server.mjs.failed` 로 옮겨진 상태다. `deploy.sh` 로 다시 배포한다.
- 재시작을 반복한다(`activating (auto-restart)`) — 로그의 예외를 본다. 재시작 간격은 1초에서 60초까지 늘어나고 멈추지는 않는다. 직전 배포 이후라면 [롤백](./operations.md#롤백)한다.
- `oom-kill` / `Killed` — `MemoryMax=320M` 에 걸렸다. `free -h` 와 함께 메모리 증가 원인(연결 수 · 누수)을 본다.
- 환경변수 오류 — 로그에 `ERROR config detail=...`이 있다. 아래 "환경변수 형식 오류로 시작하지 않을 때".

수동 재시작:

```bash
sudo systemctl restart next-hansu-relay
```

---

## 환경변수 형식 오류로 시작하지 않을 때

서버는 시작할 때 `/etc/next-hansu-relay/env`를 검사하고(`src/config.ts`), 필수값이 없거나 형식이 틀리면 `ERROR config detail=...`을 남기고 종료 코드 1 로
바로 끝난다. 흔한 원인은 `ALLOWED_ORIGINS`에 **끝 슬래시나 경로**가 붙은 것이다(`https://example.com/`, `https://example.com/app`). 대문자 호스트·
기본 포트(`https://example.com:443`)도 같다 — 브라우저의 `Origin` 헤더와 영영 맞지 않으므로 서버가 시작을 거부한다. Terraform 변수 검증이
같은 규칙으로 막지만, VM 에서 `sudoedit`로 고친 값은 검증을 거치지 않는다.

증상:

- `systemctl status next-hansu-relay`가 `activating (auto-restart)`를 반복한다(재시작 간격 1초 → 최대 60초). VM 안 `/healthz`가 연결 거부.
- 바깥에서는 Caddy 가 10초(`lb_try_duration`) 붙잡다가 502 를 돌려준다. 웹은 릴레이에 붙지 못하고 Supabase 로 커서를 보낸다.
- 이 상태에서 `deploy.sh`를 돌리면 `/healthz` 확인이 `HEALTH_TIMEOUT`(30초) 동안 실패하고 `✗ /healthz 실패 — 최근 로그:` 아래에 `ERROR config`가
  보인다. 이어서 이전 파일로 되돌리지만, env 는 그대로라 이전 파일도 같은 이유로 뜨지 않아 `✗ 롤백 후에도 /healthz 실패`로 끝난다.
  첫 배포였다면 서비스를 멈추고 새 파일을 `server.mjs.failed`로 옮긴다. **새 빌드의 문제가 아니라 env 문제다.**

확인:

```bash
ssh ubuntu@<ip> 'journalctl -u next-hansu-relay -n 50 --no-pager | grep "ERROR config"'
ssh ubuntu@<ip> 'sudo grep ALLOWED_ORIGINS /etc/next-hansu-relay/env'
```

복구:

1. `sudoedit /etc/next-hansu-relay/env`로 값을 고친다(형식은 [operations.md](./operations.md#환경변수-변경)). 같은 값을 `terraform.tfvars`에도 고쳐 둔다.
2. `sudo systemctl restart next-hansu-relay` 뒤 `curl -fsS http://127.0.0.1:8080/healthz`로 확인한다.
3. `deploy.sh`가 롤백한 상태라면 VM 에는 이전 빌드가 돈다. 새 빌드가 필요하면 `deploy.sh`를 다시 실행한다. 첫 배포가 실패해 `server.mjs.failed`만 남았으면
   2 대신 `deploy.sh`를 다시 실행한다(실행 파일이 없어 서비스가 시작을 건너뛴다).

---

## 인증서 · 연결 문제

```bash
ssh ubuntu@<ip>
journalctl -u caddy -n 200 --no-pager | grep -iE 'error|acme|challenge|certificate'
sudo iptables -L INPUT -n --line-numbers
```

- **DNS 가 다른 IP 를 가리킨다** — 예약 IP 라 인스턴스를 다시 만들어도 IP 는 그대로지만, `terraform destroy` 뒤에 다시 만들었으면 바뀐다. A 레코드를 `terraform output public_ip` 값으로 고친다. Caddy 는 알아서 재시도한다.
- **ACME 챌린지 실패** — 80/443 이 막혔다. OCI Security List(콘솔)와 VM iptables 둘 다 열려 있어야 한다. iptables 에서 `REJECT` 줄보다 위에 `dpt:80` · `dpt:443` ACCEPT 가 있는지 본다. 없으면:

  ```bash
  sudo bash /opt/next-hansu-relay/bin/bootstrap.sh   # 멱등이다. 포트 열기 · 저장까지 다시 한다
  ```

- **Let's Encrypt 발급 한도** — 같은 이름으로 인스턴스를 자주 다시 만들면 걸릴 수 있다([gotchas.md](./gotchas.md#lets-encrypt-발급-한도)). 로그에 `rateLimited` 가 보이면 기다린다.

---

## 인스턴스가 사라졌거나 멈췄을 때

OCI 콘솔 > Compute > Instances 에서 상태를 본다.

- **STOPPED** — Always Free 유휴 회수 정책으로 멈췄을 수 있다([gotchas.md](./gotchas.md#always-free-유휴-인스턴스는-회수될-수-있다)). 콘솔에서 Start 하면 서비스가 자동으로 올라온다(퍼블릭 IP 는 그대로일 수도, 바뀔 수도 있으니 확인).
- **TERMINATED / 목록에 없음** — 아래 "인스턴스 재생성".
- **SSH 만 안 된다** — 내 공인 IP 가 바뀌었을 수 있다. `admin_cidr` 를 고치고 `terraform apply`.

---

## 인스턴스 재생성

인스턴스는 소모품이다. 상태는 `server.mjs`(저장소에서 다시 빌드)와 env 값(`terraform.tfvars`)뿐이다.

```bash
cd apps/server/deploy/terraform
terraform plan -replace=oci_core_instance.relay -out=tfplan   # 인스턴스 1개 교체만 나오는지 확인
terraform apply tfplan
terraform output                                              # public_ip 는 그대로다(예약 IP)
```

콘솔에서 이미 지워졌다면 `-replace` 없이 `terraform plan` 만 해도 새로 만든다.

이후 [README.md](./README.md#최초-구성) 의 4(cloud-init 대기) → 5(첫 배포)를 다시 한다. IP 가 그대로라 DNS 는 고치지 않는다. 호스트 키는 새로 만들어지므로 `ssh-keygen -R <ip>` 로 `known_hosts` 의 옛 키를 지운다.

---

## 전체 삭제

```bash
cd apps/server/deploy/terraform
terraform plan -destroy -out=tfplan    # 지워지는 것이 이 구성의 6개 리소스뿐인지 확인
terraform apply tfplan
```

부트 볼륨은 `preserve_boot_volume = false` 라 인스턴스와 함께 지워진다. 끝나면 DNS A 레코드도 지운다. 웹은 릴레이 연결에 실패하고 Supabase 로 동작한다.
