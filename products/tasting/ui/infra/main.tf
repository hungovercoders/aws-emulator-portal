# Tasting UI. It has its own state: applying it touches nothing else.
terraform {
  required_version = ">= 1.9"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "6.73.0"
    }
  }
}

provider "aws" {
  region = "us-east-1"
}

variable "public_url" {
  description = "Set only on the emulator: where the browser finds this UI."
  type        = string
  default     = null
}

data "aws_ssm_parameter" "portal" {
  for_each = toset(["portal/origin", "registry/table", "products/tasting/api_url"])
  name     = "/portal-demo/${each.key}"
}

module "site" {
  source         = "../../../../modules/static-site"
  name           = "portal-demo-tasting"
  allowed_origin = data.aws_ssm_parameter.portal["portal/origin"].insecure_value
  tags           = { product = "tasting" }
}

# What scripts/deploy.mjs needs to build, upload and register the UI.
output "api_url" {
  value = data.aws_ssm_parameter.portal["products/tasting/api_url"].insecure_value
}

output "registry_table" {
  value = data.aws_ssm_parameter.portal["registry/table"].insecure_value
}

output "portal_origin" {
  value = data.aws_ssm_parameter.portal["portal/origin"].insecure_value
}

output "app_id" {
  value = module.site.app_id
}

output "url" {
  value = coalesce(var.public_url, module.site.url)
}
