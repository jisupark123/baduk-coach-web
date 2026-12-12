terraform {
  required_version = ">= 1.5.0"

  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "~> 9.16"
    }
  }

  # 상태는 로컬 파일(terraform.tfstate)에 둔다. 저장소에는 커밋하지 않는다(../.gitignore).
}

# 인증은 ~/.oci/config 의 프로파일(API 키 방식)을 쓴다. 키·OCID 를 여기에 적지 않는다.
provider "oci" {
  region              = var.region
  config_file_profile = var.oci_config_profile
}
