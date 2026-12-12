locals {
  # Always Free 대상 AMD 마이크로 셰이프(1/8 OCPU 버스트, 메모리 1GB). 테넌시당 2대까지 무료.
  # 다른 셰이프로 바꾸면 Always Free 범위를 벗어나 과금될 수 있다.
  shape = "VM.Standard.E2.1.Micro"

  # 부트 볼륨 크기(GB). Always Free 블록 스토리지는 부트·블록 볼륨 합쳐 200GB 까지다.
  # 키우거나 인스턴스를 여러 대 만들면 이 한도를 넘지 않는지 확인할 것.
  boot_volume_size_in_gbs = 50

  availability_domain = data.oci_identity_availability_domains.ads.availability_domains[var.availability_domain_number - 1].name

  # 최신 Ubuntu 24.04(x86_64, Minimal 아님) 플랫폼 이미지.
  ubuntu_image = data.oci_core_images.ubuntu_2404.images[0]

  # deploy/cloud-init.yaml 에 값을 채운다. Caddyfile 은 deploy/caddy/Caddyfile 원본을 그대로 넣는다.
  user_data = templatefile("${path.module}/../cloud-init.yaml", {
    domain                   = var.domain
    supabase_url             = var.supabase_url
    supabase_publishable_key = var.supabase_publishable_key
    allowed_origins          = join(",", var.allowed_origins)
    caddyfile                = file("${path.module}/../caddy/Caddyfile")
  })
}

data "oci_identity_availability_domains" "ads" {
  compartment_id = var.tenancy_ocid
}

data "oci_core_images" "ubuntu_2404" {
  compartment_id           = var.compartment_ocid
  operating_system         = "Canonical Ubuntu"
  operating_system_version = "24.04"
  shape                    = local.shape
  state                    = "AVAILABLE"
  sort_by                  = "TIMECREATED"
  sort_order               = "DESC"

  # 같은 버전의 Minimal·aarch64 이미지를 걸러 낸다. 예: Canonical-Ubuntu-24.04-2026.09.18-0
  filter {
    name   = "display_name"
    values = ["^Canonical-Ubuntu-24\\.04-[0-9.]+-[0-9]+$"]
    regex  = true
  }
}

resource "oci_core_instance" "relay" {
  compartment_id      = var.compartment_ocid
  availability_domain = local.availability_domain
  display_name        = var.name_prefix
  shape               = local.shape
  # E2.1.Micro 는 고정 셰이프라 shape_config 를 주지 않는다(Flex 셰이프에서만 OCPU·메모리를 지정).

  source_details {
    source_type             = "image"
    source_id               = local.ubuntu_image.id
    boot_volume_size_in_gbs = local.boot_volume_size_in_gbs
  }

  create_vnic_details {
    subnet_id = oci_core_subnet.public.id
    # 임시(ephemeral) 퍼블릭 IP. Always Free 마이크로 인스턴스에 포함된다.
    # 예약(reserved) 퍼블릭 IP 는 쓰지 않는다. 인스턴스를 다시 만들면 IP 가 바뀌므로 DNS 를 갱신해야 한다.
    assign_public_ip = true
    hostname_label   = "relay"
  }

  metadata = {
    ssh_authorized_keys = trimspace(var.ssh_public_key)
    user_data           = base64encode(local.user_data)
  }

  # 인스턴스 삭제 시 부트 볼륨도 함께 지운다. 남겨 두면 Always Free 스토리지 200GB 를 계속 차지한다.
  preserve_boot_volume = false

  lifecycle {
    ignore_changes = [
      # 새 Ubuntu 이미지가 나올 때마다 인스턴스가 교체되지 않도록 한다. OS 갱신은 VM 안의 자동 보안 업데이트가 맡는다.
      source_details[0].source_id,
      # cloud-init 은 최초 부팅에만 실행되므로 이후 변수 변경은 VM 에 반영되지 않는다.
      # 값을 바꾸려면 VM 의 /etc/baduk-relay/env 를 직접 고치거나 인스턴스를 교체한다(../docs/operations.md 참고).
      metadata,
      # OCI 가 자동으로 붙이는 태그(Oracle-Tags.CreatedBy 등) 때문에 매번 diff 가 생기는 것을 막는다.
      defined_tags,
    ]
  }
}
