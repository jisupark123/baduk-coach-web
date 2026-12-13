# ---------------------------------------------------------------------------
# OCI 계정·위치
# ---------------------------------------------------------------------------

variable "tenancy_ocid" {
  description = "테넌시 OCID. 가용 도메인 목록 조회에 쓴다."
  type        = string

  validation {
    condition     = startswith(var.tenancy_ocid, "ocid1.tenancy.")
    error_message = "tenancy_ocid 는 ocid1.tenancy. 으로 시작해야 합니다."
  }
}

variable "compartment_ocid" {
  description = "리소스를 만들 compartment OCID. 이 서비스 전용 compartment 를 권장한다."
  type        = string

  validation {
    condition     = startswith(var.compartment_ocid, "ocid1.compartment.") || startswith(var.compartment_ocid, "ocid1.tenancy.")
    error_message = "compartment_ocid 는 ocid1.compartment. (또는 루트 compartment 인 ocid1.tenancy.) 으로 시작해야 합니다."
  }
}

variable "region" {
  description = "OCI 리전 식별자. 예: ap-chuncheon-1. Always Free 컴퓨트는 홈 리전에서만 만들 수 있다."
  type        = string
}

variable "oci_config_profile" {
  description = "~/.oci/config 에서 사용할 프로파일 이름."
  type        = string
  default     = "DEFAULT"
}

variable "availability_domain_number" {
  description = "인스턴스를 둘 가용 도메인 번호(1부터). E2.1.Micro 는 리전의 특정 가용 도메인 하나에서만 만들 수 있으므로, 생성 오류가 나면 콘솔에서 해당 가용 도메인을 확인해 바꾼다."
  type        = number
  default     = 1

  validation {
    condition     = var.availability_domain_number >= 1 && floor(var.availability_domain_number) == var.availability_domain_number
    error_message = "availability_domain_number 는 1 이상의 정수여야 합니다."
  }
}

# ---------------------------------------------------------------------------
# 접속
# ---------------------------------------------------------------------------

variable "ssh_public_key" {
  description = "기본 사용자(ubuntu)에 등록할 SSH 공개키 한 줄(authorized_keys 형식)."
  type        = string

  validation {
    condition     = can(regex("^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\\.com|sk-ecdsa-sha2-nistp256@openssh\\.com) [A-Za-z0-9+/=]+( .*)?$", trimspace(var.ssh_public_key)))
    error_message = "ssh_public_key 는 'ssh-ed25519 AAAA... comment' 같은 공개키 한 줄이어야 합니다(개인키를 넣지 마세요)."
  }
}

variable "admin_cidr" {
  description = "SSH(22) 접속을 허용할 IPv4 CIDR. 보통 관리자 공인 IP/32."
  type        = string

  validation {
    condition     = can(cidrnetmask(var.admin_cidr)) && var.admin_cidr != "0.0.0.0/0"
    error_message = "admin_cidr 는 IPv4 CIDR(예: 203.0.113.10/32)이어야 하며 0.0.0.0/0 은 허용하지 않습니다."
  }
}

# ---------------------------------------------------------------------------
# 릴레이 서버 설정 (../cloud-init.yaml 을 거쳐 /etc/next-hansu-relay/env, Caddy SITE_ADDRESS 에 들어간다)
# 인스턴스 생성 후에는 바꿔도 반영되지 않는다(compute.tf 의 ignore_changes 참고).
# ---------------------------------------------------------------------------

variable "domain" {
  description = "릴레이 서버 도메인. Caddy 가 이 이름으로 TLS 인증서를 자동 발급한다. 예: relay.example.com"
  type        = string

  validation {
    condition     = can(regex("^([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z]{2,}$", var.domain))
    error_message = "domain 은 소문자 FQDN(예: relay.example.com)이어야 합니다."
  }
}

variable "supabase_url" {
  description = "Supabase 프로젝트 URL. 예: https://xxxx.supabase.co"
  type        = string

  validation {
    condition     = can(regex("^https://[A-Za-z0-9.-]+(:[0-9]+)?/?$", var.supabase_url))
    error_message = "supabase_url 은 https://host 형식이어야 합니다."
  }
}

variable "supabase_publishable_key" {
  description = "Supabase publishable 키(브라우저에 노출되는 공개 키). service_role/secret 키를 넣지 않는다."
  type        = string

  validation {
    condition     = can(regex("^[A-Za-z0-9._-]+$", var.supabase_publishable_key)) && !startswith(var.supabase_publishable_key, "sb_secret_")
    error_message = "supabase_publishable_key 는 공백·따옴표 없는 키 문자열이어야 하며 secret 키(sb_secret_)는 허용하지 않습니다."
  }
}

variable "allowed_origins" {
  description = "WebSocket 연결을 허용할 웹 origin 목록. 서버 환경변수 ALLOWED_ORIGINS 에 쉼표로 이어 붙여 들어간다."
  type        = list(string)

  validation {
    # 서버(src/config.ts)는 브라우저 Origin 헤더 모양(new URL(o).origin 과 같은 값)이 아니면 시작하지 않는다.
    # 그래서 경로·끝 슬래시뿐 아니라 대문자 호스트와 기본 포트(https :443, http :80)도 여기서 막는다.
    condition = length(var.allowed_origins) > 0 && alltrue([
      for o in var.allowed_origins : can(regex("^https?://[a-z0-9.-]+(:[0-9]+)?$", o)) && !can(regex("^https://.*:443$", o)) && !can(regex("^http://.*:80$", o))
    ])
    error_message = "allowed_origins 의 각 항목은 경로·끝 슬래시 없는 소문자 origin(예: https://example.com)이어야 하며 기본 포트(:443, :80)는 적지 않습니다."
  }
}

# ---------------------------------------------------------------------------
# 기타
# ---------------------------------------------------------------------------

variable "name_prefix" {
  description = "리소스 표시 이름 접두사."
  type        = string
  default     = "next-hansu-relay"
}
