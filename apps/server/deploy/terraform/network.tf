# VCN 하나 + 퍼블릭 서브넷 하나. Free Tier 테넌시는 VCN 을 2개까지 만들 수 있다.

locals {
  vcn_cidr    = "10.0.0.0/16"
  subnet_cidr = "10.0.1.0/24"
}

resource "oci_core_vcn" "relay" {
  compartment_id = var.compartment_ocid
  display_name   = "${var.name_prefix}-vcn"
  cidr_blocks    = [local.vcn_cidr]
  dns_label      = "nexthansurelay"
}

resource "oci_core_internet_gateway" "relay" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.relay.id
  display_name   = "${var.name_prefix}-igw"
  enabled        = true
}

resource "oci_core_route_table" "public" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.relay.id
  display_name   = "${var.name_prefix}-public-rt"

  route_rules {
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
    network_entity_id = oci_core_internet_gateway.relay.id
  }
}

resource "oci_core_security_list" "public" {
  compartment_id = var.compartment_ocid
  vcn_id         = oci_core_vcn.relay.id
  display_name   = "${var.name_prefix}-public-sl"

  # 아웃바운드: 패키지 설치, ACME(인증서 발급), Supabase 호출 등에 필요하므로 전부 허용.
  egress_security_rules {
    description = "모든 아웃바운드"
    destination = "0.0.0.0/0"
    protocol    = "all"
  }

  # SSH: 관리자 CIDR 에서만.
  ingress_security_rules {
    description = "SSH (관리자)"
    source      = var.admin_cidr
    protocol    = "6" # TCP
    tcp_options {
      min = 22
      max = 22
    }
  }

  # HTTP: Caddy 의 ACME HTTP-01 챌린지와 HTTPS 리다이렉트용.
  ingress_security_rules {
    description = "HTTP (ACME, HTTPS 리다이렉트)"
    source      = "0.0.0.0/0"
    protocol    = "6"
    tcp_options {
      min = 80
      max = 80
    }
  }

  ingress_security_rules {
    description = "HTTPS / WSS"
    source      = "0.0.0.0/0"
    protocol    = "6"
    tcp_options {
      min = 443
      max = 443
    }
  }

  # Caddy 기본 HTTP/3(QUIC).
  ingress_security_rules {
    description = "HTTP/3 (QUIC)"
    source      = "0.0.0.0/0"
    protocol    = "17" # UDP
    udp_options {
      min = 443
      max = 443
    }
  }

  # 포트를 여는 규칙이 아니라 Path MTU Discovery 용 ICMP(type 3 code 4)다.
  # OCI 기본 Security List 에도 들어 있는 규칙으로, 빼면 일부 경로에서 큰 TLS 패킷이 막힐 수 있다.
  ingress_security_rules {
    description = "ICMP fragmentation needed (Path MTU Discovery)"
    source      = "0.0.0.0/0"
    protocol    = "1" # ICMP
    icmp_options {
      type = 3
      code = 4
    }
  }
}

resource "oci_core_subnet" "public" {
  compartment_id             = var.compartment_ocid
  vcn_id                     = oci_core_vcn.relay.id
  display_name               = "${var.name_prefix}-public-subnet"
  cidr_block                 = local.subnet_cidr
  dns_label                  = "public"
  route_table_id             = oci_core_route_table.public.id
  security_list_ids          = [oci_core_security_list.public.id]
  prohibit_public_ip_on_vnic = false
}
