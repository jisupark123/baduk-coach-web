#!/usr/bin/env bash
# 운영 서비스(katago-server)와 함께 쓰는 리눅스 서버에서 `pnpm dev -- --tailscale`을 자원 상한 안에 띄운다(docs/LOCAL_DEV.md §10).
#
# 사용법:
#   scripts/dev/shared-host.sh setup    상한(systemd slice)과 rootless Docker 설정 파일을 만든다(한 번만)
#   scripts/dev/shared-host.sh start [인자...]   백그라운드로 띄운다. SSH 가 끊겨도 계속 돈다. 인자는 dev 명령에 그대로 넘긴다
#   scripts/dev/shared-host.sh exec <명령...>   이미지 받기·설치·검사 같은 무거운 명령을 같은 상한 안에서 실행한다
#   scripts/dev/shared-host.sh logs | status
#   scripts/dev/shared-host.sh stop     이 프로젝트의 dev 서버·Docker 를 모두 내린다(DB 볼륨은 남는다)
#   scripts/dev/shared-host.sh assert <dev|stack>   dev 스크립트가 부른다. 이 서버에서 상한·잠금을 거치지 않은 실행이면 실패한다
#
# - 이 서버의 모든 프로젝트(baduk-coach-web·doda)가 slice·Docker 데몬·유닛 이름(devserver)을 함께 쓴다. 유닛 이름이 잠금이다 — 한 프로젝트가
#   떠 있으면 systemd 가 다른 프로젝트의 start 를 거부하고, 서버가 죽으면 잠금도 풀린다.
# - dev 서버와 rootless Docker(데몬·컨테이너)를 모두 devserver.slice 에 넣어 합계로 제한한다. 상한을 넘으면 이 안의 프로세스만 죽는다.
# - 스왑은 쓰지 않는다. 호스트 가용 메모리가 모자라거나 스왑이 늘면 감시 루프가 slice 전체를 내린다.
# - 두 레포의 scripts/dev/shared-host.sh 는 바로 아래 프로젝트 설정만 다르다. 나머지를 고치면 다른 레포도 같이 고친다.
set -euo pipefail

PROJECT=baduk-coach-web
# 이 프로젝트의 Supabase 스택 이름(컨테이너 라벨). worktree 스택은 뒤에 `-wt-*`가 붙는다
STACK=next-hansu-web
DOC='docs/LOCAL_DEV.md §10'
DEV_COMMAND=(pnpm dev -- --tailscale)

SLICE=devserver.slice
UNIT=devserver
MEMORY_MAX_MB=6144
CPU_QUOTA=600%
# dev 서버를 띄울 때·exec 를 시작할 때 필요한 가용 메모리 / 도는 동안 지킬 가용 메모리 / 허용하는 스왑 증가량 (MB)
START_AVAILABLE_MB=12288
EXEC_AVAILABLE_MB=10240
MIN_AVAILABLE_MB=${DEVSERVER_MIN_AVAILABLE_MB:-6144}
MAX_SWAP_GROWTH_MB=512
STACK_LABEL=com.supabase.cli.project

SELF=$(readlink -f "$0")
ROOT=$(cd "$(dirname "$SELF")/../.." && pwd)
CONFIG=${XDG_CONFIG_HOME:-$HOME/.config}
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}
export DOCKER_HOST=unix://$XDG_RUNTIME_DIR/docker.sock

fail() {
  echo "[shared-host] $*" >&2
  exit 1
}

available_mb() { awk '/^MemAvailable:/ { print int($2 / 1024) }' /proc/meminfo; }
swap_used_mb() { awk '/^SwapTotal:/ { t = $2 } /^SwapFree:/ { f = $2 } END { print int((t - f) / 1024) }' /proc/meminfo; }

use_node() {
  local nvm=${NVM_DIR:-$HOME/.nvm}/nvm.sh version
  version=$(cat "$ROOT/.nvmrc")
  [ -s "$nvm" ] || return 0

  # nvm 은 -eu 에서 돌지 않는다
  set +eu
  # shellcheck disable=SC1090
  . "$nvm"
  nvm use "$version" >/dev/null || fail "먼저 nvm install $version 을 실행하세요."
  set -eu
}

# start·stop 이 서로 겹치지 않게 한다. 잠금은 이 스크립트가 끝나면 풀린다
lock() {
  exec 9>"$XDG_RUNTIME_DIR/devserver.lock"
  flock -n 9 || fail "다른 start·stop 이 진행 중입니다. 끝난 뒤 다시 실행하세요."
}

# dev 서버를 띄운 프로젝트. 떠 있지 않으면 빈 문자열
owner() {
  case "$(systemctl --user show "$UNIT.service" -p ActiveState --value)" in
    active | activating | deactivating | reloading) systemctl --user show "$UNIT.service" -p Description --value ;;
  esac
}

docker_running() { systemctl --user is-active --quiet docker.service; }

is_own_stack() { [ "$1" = "$STACK" ] || [[ "$1" == "$STACK"-wt-* ]]; }

# 떠 있는 Supabase 컨테이너 ID 를 한 줄씩. own: 이 프로젝트, foreign: 다른 프로젝트
stack_containers() {
  local id project rows
  docker_running || return 0
  rows=$(docker ps --filter "label=$STACK_LABEL" --format "{{.ID}} {{.Label \"$STACK_LABEL\"}}")
  while read -r id project; do
    [ -n "$id" ] || continue
    if is_own_stack "$project"; then
      [ "$1" != own ] || echo "$id"
    else
      [ "$1" != foreign ] || echo "$id"
    fi
  done <<< "$rows"
}

# docker stop 으로 멈춘 컨테이너는 데몬을 다시 띄워도 살아나지 않는다(restart=unless-stopped). DB 는 연결이 모두 끊긴 뒤 마지막에 멈춘다
stop_containers() {
  local ids=("$@") db=() rest=() id
  [ ${#ids[@]} -gt 0 ] || return 0
  for id in "${ids[@]}"; do
    if [[ "$(docker inspect -f '{{.Name}}' "$id")" == /supabase_db_* ]]; then db+=("$id"); else rest+=("$id"); fi
  done
  [ ${#rest[@]} -eq 0 ] || docker stop -t 10 "${rest[@]}" >/dev/null
  [ ${#db[@]} -eq 0 ] || docker stop -t 30 "${db[@]}" >/dev/null
}

# 다른 프로젝트가 dev 서버나 스택을 띄워 두었으면 멈춘다
require_no_other() {
  local current
  current=$(owner)
  [ -z "$current" ] || [ "$current" = "$PROJECT" ] ||
    fail "$current 개발 서버가 떠 있습니다. 한 번에 하나만 띄웁니다. 그 레포에서 scripts/dev/shared-host.sh stop 을 먼저 실행하세요."
  [ -z "$(stack_containers foreign)" ] ||
    fail "다른 프로젝트의 Supabase 스택이 떠 있습니다($(docker ps --filter "label=$STACK_LABEL" --format "{{.Label \"$STACK_LABEL\"}}" | sort -u | tr '\n' ' ')). 그 레포에서 scripts/dev/shared-host.sh stop 을 먼저 실행하세요."
}

# 상한이 실제로 걸리지 않으면 아무것도 띄우지 않는다
require_slice() {
  [ -f "$CONFIG/systemd/user/$SLICE" ] || fail "먼저 setup 을 실행하세요."
  systemctl --user start "$SLICE"
  local cgroup=/sys/fs/cgroup$(systemctl --user show "$SLICE" -p ControlGroup --value)
  [ "$(cat "$cgroup/memory.max")" = $((MEMORY_MAX_MB * 1024 * 1024)) ] && [ "$(cat "$cgroup/memory.swap.max")" = 0 ] ||
    fail "$SLICE 의 메모리 상한이 ${MEMORY_MAX_MB}MB 가 아닙니다. setup 을 다시 실행하세요."
}

require_docker() {
  local was_running=1
  docker_running || was_running=0
  systemctl --user start docker.service 2>/dev/null || fail "rootless Docker 가 없습니다($DOC)."
  [ "$(systemctl --user show docker.service -p Slice --value)" = "$SLICE" ] || fail "docker.service 가 $SLICE 밖에 있습니다. setup 뒤 Docker 를 다시 띄우세요."
  docker info --format '{{.SecurityOptions}}' 2>/dev/null | grep -q rootless || fail "$DOCKER_HOST 가 rootless Docker 가 아닙니다."
  # 정상 종료하지 못한 다른 프로젝트의 컨테이너는 데몬이 뜰 때 되살아난다. 방금 데몬을 띄웠다면 쓰는 사람이 없으므로 멈춘다
  if [ "$was_running" = 0 ]; then
    local ids
    mapfile -t ids < <(stack_containers foreign)
    [ ${#ids[@]} -eq 0 ] || echo "[shared-host] 되살아난 다른 프로젝트의 컨테이너 ${#ids[@]}개를 멈춥니다."
    stop_containers "${ids[@]}"
  fi
}

setup() {
  local units=$CONFIG/systemd/user daemon=$CONFIG/docker/daemon.json

  mkdir -p "$units/docker.service.d" "$(dirname "$daemon")"
  cat > "$units/$SLICE" <<UNIT_FILE
[Unit]
Description=개발 서버 자원 상한(baduk-coach-web·doda 공용)

[Slice]
MemoryMax=${MEMORY_MAX_MB}M
MemorySwapMax=0
CPUQuota=$CPU_QUOTA
CPUWeight=20
TasksMax=4096
UNIT_FILE
  printf '[Service]\nSlice=%s\n' "$SLICE" > "$units/docker.service.d/devserver.conf"

  if [ -e "$daemon" ]; then
    grep -q "\"cgroup-parent\": \"$SLICE\"" "$daemon" || fail "$daemon 의 cgroup-parent 가 $SLICE 가 아닙니다. 직접 고친 뒤 다시 실행하세요."
    echo "[shared-host] $daemon 이 이미 있어 그대로 둡니다. default-network-opts 를 확인하세요."
  else
    # 컨테이너도 같은 상한에 넣고, 공개 포트는 LAN 이 아니라 127.0.0.1 에만 연다
    cat > "$daemon" <<DAEMON
{
  "exec-opts": ["native.cgroupdriver=systemd"],
  "cgroup-parent": "$SLICE",
  "ip": "127.0.0.1",
  "default-network-opts": { "bridge": { "com.docker.network.bridge.host_binding_ipv4": "127.0.0.1" } },
  "log-driver": "local"
}
DAEMON
  fi

  systemctl --user daemon-reload
  require_slice
  echo "[shared-host] 상한을 만들었습니다: 메모리 ${MEMORY_MAX_MB}MB, 스왑 0, CPU $CPU_QUOTA"
}

# unit 안에서 돈다: 명령을 띄우고 호스트 메모리를 감시한다
guard() {
  local swap_start available swap
  swap_start=$(swap_used_mb)
  "$@" &
  local child=$!

  while kill -0 "$child" 2>/dev/null; do
    available=$(available_mb)
    swap=$(($(swap_used_mb) - swap_start))
    if [ "$available" -lt "$MIN_AVAILABLE_MB" ] || [ "$swap" -gt "$MAX_SWAP_GROWTH_MB" ]; then
      echo "[shared-host] 운영 서비스를 지키려고 개발 서버를 내립니다(가용 ${available}MB, 스왑 증가 ${swap}MB)."
      systemctl --user --no-block stop "$SLICE"
      exit 1
    fi
    sleep 2
  done
  wait "$child"
}

require_available() {
  local available
  available=$(available_mb)
  [ "$available" -ge "$1" ] || fail "가용 메모리 ${available}MB 가 기준 ${1}MB 보다 적어 실행하지 않습니다."
}

start() {
  lock
  [ "$(owner)" != "$PROJECT" ] || fail "이미 떠 있습니다. 다시 띄우려면 먼저 stop 을 실행하세요."
  require_no_other
  require_available "$START_AVAILABLE_MB"
  require_slice
  require_docker
  use_node
  systemd-run --user --unit="$UNIT" --description="$PROJECT" --collect --slice="$SLICE" --nice=10 --working-directory="$ROOT" \
    --setenv=PATH="$PATH" --setenv=DOCKER_HOST="$DOCKER_HOST" "$SELF" _guard "${DEV_COMMAND[@]}" "$@"
  echo "[shared-host] 띄웠습니다. 주소는 'logs'에서 확인하세요."
}

stop() {
  local ids
  lock
  require_no_other
  systemctl --user stop "$UNIT.service" 2>/dev/null || true
  # exec 로 띄운 것(스택과 함께 뜬 도구 포함)도 이 프로젝트 것만 내린다
  systemctl --user stop "devexec-$PROJECT-*.scope"
  mapfile -t ids < <(stack_containers own)
  stop_containers "${ids[@]}"
  if docker_running && [ -z "$(docker ps -q)" ]; then systemctl --user stop docker.service; fi
  echo "[shared-host] 내렸습니다."
}

# dev: dev 서버 전체, stack: Supabase 스택만. 이 서버가 아니면(setup 을 하지 않았으면) 통과한다
assert_allowed() {
  [ -f "$CONFIG/systemd/user/$SLICE" ] || return 0
  local cgroup
  cgroup=$(cut -d: -f3 /proc/self/cgroup)
  case "$1" in
    dev) [[ "$cgroup" == *"/$SLICE/$UNIT.service"* ]] || fail "이 서버에서는 scripts/dev/shared-host.sh start 로만 띄웁니다($DOC)." ;;
    stack)
      [[ "$cgroup" == *"/$SLICE/"* ]] || fail "이 서버에서는 scripts/dev/shared-host.sh exec <명령> 으로 실행합니다($DOC)."
      require_no_other
      ;;
    *) fail "사용법: assert <dev|stack>" ;;
  esac
}

command=${1:-}
[ $# -gt 0 ] && shift

case "$command" in
  setup) setup ;;
  start) start "$@" ;;
  exec)
    [ $# -gt 0 ] || fail "사용법: exec <명령...>"
    require_available "$EXEC_AVAILABLE_MB"
    require_slice
    use_node
    # 상한을 넘으면 dev 서버보다 이 명령이 먼저 죽게 한다(choom)
    exec systemd-run --user --scope --quiet --collect --unit="devexec-$PROJECT-$$" --slice="$SLICE" --nice=10 -- "$SELF" _guard choom -n 900 -- "$@"
    ;;
  _guard) guard "$@" ;;
  assert) assert_allowed "${1:-}" ;;
  logs)
    [ "$(owner)" = "$PROJECT" ] || echo "[shared-host] 지금 떠 있는 개발 서버: $(owner | grep . || echo 없음). 아래 로그는 다른 프로젝트의 것일 수 있습니다."
    exec journalctl --user -u "$UNIT" -n 100 -f -o cat
    ;;
  status)
    echo "떠 있는 개발 서버: $(owner | grep . || echo 없음)"
    systemctl --user --no-pager status "$SLICE" || true
    echo "호스트 가용 메모리 $(available_mb)MB, 스왑 사용 $(swap_used_mb)MB"
    ;;
  stop) stop ;;
  *) fail "사용법: $0 <setup|start|exec|logs|status|stop>" ;;
esac
