# 반드시 알아야 할 함정과 제약

---

## 비용 · 가용성

### Always Free 유휴 인스턴스는 회수될 수 있다

OCI 는 7일 동안 다음을 모두 만족하는 Always Free 인스턴스를 유휴로 보고 회수(정지)할 수 있다고 안내한다.

- CPU 사용률 95 퍼센타일 20% 미만
- 네트워크 사용률 20% 미만
- (메모리 20% 미만 — A1 셰이프에만 해당, 이 구성의 E2.1.Micro 는 해당 없음)

커서 릴레이는 평소 부하가 낮아 이 조건에 걸리기 쉽다. 회수되면 [recovery.md](./recovery.md#인스턴스가-사라졌거나-멈췄을-때) 대로 다시 시작하거나 만든다. 그동안 웹은 Supabase 로 동작한다. 계정을 Pay As You Go 로 올리면 회수 대상에서 빠진다고 알려져 있지만, 공식 문서로 확인하지 못했다 — 올리기 전에 확인할 것(올려도 Always Free 한도 안의 사용량은 과금되지 않는다).

### 단일 인스턴스, SLA 없음

인스턴스 1대 · 가용 도메인 1개다. 하드웨어 점검 · 회수 · 재부팅 동안 릴레이는 없다. 이를 감수하는 이유는 **웹이 릴레이 실패 시 Supabase 경로로 자동 전환**하기 때문이다. 릴레이는 "있으면 더 빠른" 경로이지 필수 경로가 아니다. 이 전제가 깨지는 변경(릴레이에서만 되는 기능 등)을 하려면 이 구성부터 다시 검토한다.

### Always Free 범위를 벗어나는 변경

다음은 과금될 수 있다. Terraform 을 고칠 때 주의한다.

- 셰이프 변경(`compute.tf` 의 `local.shape`). Always Free 는 `VM.Standard.E2.1.Micro` 2대 또는 A1.Flex 한도뿐이다
- 부트 볼륨을 키우거나 인스턴스를 늘려 블록 스토리지 합계가 200GB 를 넘는 것
- 로드밸런서 · 예약 퍼블릭 IP 추가
- 홈 리전이 아닌 리전에 만드는 것(Always Free 컴퓨트는 홈 리전 전용)

---

## 인프라

### 퍼블릭 IP 는 예약 IP 이고, 인스턴스가 뜬 직후에 붙는다

예약 IP(`oci_core_public_ip.relay`)를 쓴다. 인스턴스를 다시 만들어도 IP 가 그대로라 DNS A 레코드를 고치지 않는다. `terraform destroy` 로 전부 지우면 IP 를 반납하므로, 다시 만들면 다른 IP 를 받는다.

Terraform 은 인스턴스를 먼저 만들고 그 VNIC 에 예약 IP 를 붙인다. 그 사이 몇 초 동안 VM 은 바깥으로 나가지 못한다. cloud-init 의 `bootcmd` 가 바깥 연결이 될 때까지(최대 5분) 기다린 뒤 패키지 설치로 넘어간다. `terraform apply` 가 인스턴스만 만들고 중간에 실패해 IP 가 붙지 않았다면 설치가 실패한 채로 남으니, `apply` 를 다시 해 IP 를 붙인 뒤 [인스턴스를 다시 만든다](./recovery.md#인스턴스-재생성).

### Terraform 변수를 바꿔도 기존 인스턴스에는 반영되지 않는다

`supabase_url` · `allowed_origins` · `domain` 등은 cloud-init 으로 최초 부팅에만 들어간다. `compute.tf` 는 `metadata` 변경을 무시하므로 `terraform apply` 해도 아무 일도 일어나지 않는다(무시하지 않으면 값 하나 바꿀 때마다 인스턴스가 교체되고 IP 가 바뀐다). 기존 인스턴스는 [VM 에서 직접 고친다](./operations.md#환경변수-변경).

같은 이유로 새 Ubuntu 이미지가 나와도 인스턴스를 교체하지 않는다(`source_details[0].source_id` 무시). OS 갱신은 VM 안의 자동 보안 업데이트가 맡는다.

### Ubuntu OCI 이미지의 iptables 가 80/443 을 막는다

OCI Ubuntu 이미지는 Security List 와 별개로 VM 안 iptables(`/etc/iptables/rules.v4`)가 22 번 외 인바운드를 REJECT 한다. Security List 만 열면 바깥에서 여전히 연결이 거부된다. cloud-init 이 REJECT 앞에 80/443(TCP) · 443(UDP) ACCEPT 를 넣고 `netfilter-persistent save` 로 저장한다.

**UFW 를 켜지 않는다.** OCI 문서는 UFW 가 부트 볼륨 연결에 필요한 필수 규칙을 지워 재부팅 후 부팅이 안 될 수 있다고 경고한다. 규칙은 `rules.v4` 로만 다룬다.

### 메모리 1GB

Caddy · Node · OS 가 1GB 를 나눠 쓴다. 스왑 1GB 를 두었지만 비상용이다. 릴레이 서버는 `MemoryMax=320M`, V8 힙 192MB(`NODE_OPTIONS`)로 묶여 있다. 서버에 메모리를 많이 쓰는 기능을 넣으면 이 값부터 본다. Docker 를 쓰지 않는 것도 이 때문이다.

### 첫 배포 전 `next-hansu-relay.service` 는 inactive 가 정상이다

`ConditionPathExists=/opt/next-hansu-relay/server.mjs` 라 실행 파일이 없으면 시작을 건너뛴다(실패가 아니다). 재시작 루프가 생기지 않게 하려는 것이다.

---

## 인증서 · DNS

### Let's Encrypt 발급 한도

같은 호스트명에 대한 인증서 발급에는 주간 한도가 있다. 인스턴스를 짧은 간격으로 여러 번 다시 만들면 걸릴 수 있다(새 인스턴스는 인증서를 처음부터 다시 받는다). 실험은 다른 하위 도메인으로 한다.

### Cloudflare 는 DNS only(회색 구름)

프록시를 켜면 TLS 를 Cloudflare 가 먼저 종단해 Caddy 의 자동 TLS 구성과 맞지 않는다.

---

## 음성(TURN) 을 올릴 때

추후 음성용 TURN 서버(coturn)를 같은 VM 이나 별도 VM 에 올리면 TURN/STUN 리스닝 포트(보통 UDP·TCP 3478, TURN over TLS 5349)와 미디어 릴레이용 UDP 포트 범위를 Security List 와 iptables 양쪽에 열어야 한다. **지금은 열지 않는다.** 필요해지면 Security List(`network.tf`)와 `cloud-init.yaml` 의 `open_port` 를 함께 고치고, 1GB · 50Mbps 마이크로 인스턴스가 미디어 릴레이를 감당할 수 있는지부터 따진다.
