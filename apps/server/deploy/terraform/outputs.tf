output "public_ip" {
  description = "인스턴스에 붙은 예약 퍼블릭 IP(인스턴스를 다시 만들어도 그대로다)."
  value       = oci_core_public_ip.relay.ip_address
}

output "ssh_command" {
  description = "SSH 접속 명령. deploy.sh 의 인자로는 ubuntu@<IP> 부분을 넘긴다."
  value       = "ssh ubuntu@${oci_core_public_ip.relay.ip_address}"
}

output "dns_record" {
  description = "DNS 에 등록할 A 레코드. 등록 후 전파돼야 Caddy 가 인증서를 받을 수 있다."
  value       = "${var.domain}. A ${oci_core_public_ip.relay.ip_address} (프록시/CDN 없이 DNS only, TTL 300 정도 권장)"
}

output "availability_domain" {
  description = "인스턴스가 만들어진 가용 도메인."
  value       = oci_core_instance.relay.availability_domain
}

output "image_name" {
  description = "인스턴스 생성에 쓴 이미지 이름(조회 시점 최신 Ubuntu 24.04)."
  value       = local.ubuntu_image.display_name
}
