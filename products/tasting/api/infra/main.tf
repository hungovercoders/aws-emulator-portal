# Tasting API. It has its own state: applying it touches nothing else.
terraform {
  required_version = ">= 1.9"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "6.73.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "2.8.1"
    }
  }
}

provider "aws" {
  region = "us-east-1"
}

variable "public_url" {
  description = "Set only on the emulator: where the browser finds this API."
  type        = string
  default     = null
}

data "aws_ssm_parameter" "portal" {
  for_each = toset(["auth/user_pool_id", "auth/issuer", "auth/client_id", "portal/origin"])
  name     = "/portal-demo/${each.key}"
}

locals {
  portal = { for key, parameter in data.aws_ssm_parameter.portal : key => parameter.insecure_value }
}

# Members of this group may use the product.
resource "aws_cognito_user_group" "this" {
  name         = "tasting"
  user_pool_id = local.portal["auth/user_pool_id"]
}

module "api" {
  source         = "../../../../modules/http-api"
  name           = "portal-demo-tasting"
  dist           = "${path.module}/../dist"
  routes         = ["GET /notes", "POST /notes", "DELETE /notes/{id}"]
  allowed_origin = local.portal["portal/origin"]
  auth = {
    issuer    = local.portal["auth/issuer"]
    client_id = local.portal["auth/client_id"]
  }
  tags = { product = "tasting" }
}

# Where the product's UI finds this API.
resource "aws_ssm_parameter" "api_url" {
  name  = "/portal-demo/products/tasting/api_url"
  type  = "String"
  value = coalesce(var.public_url, module.api.url)
}

output "api_url" {
  value = module.api.url
}
