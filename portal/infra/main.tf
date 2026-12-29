# The portal: who people are, which products there are, and the page they slot into.
# It names no product. What products need to know is published in Parameter Store.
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

variable "issuer_host" {
  description = "Set only on the emulator, whose tokens name the emulator."
  type        = string
  default     = "cognito-idp.us-east-1.amazonaws.com"
}

variable "public_url" {
  description = "Set only on the emulator: where the browser finds the portal."
  type        = string
  default     = null
}

locals {
  origin = coalesce(var.public_url, module.site.url)
  auth = {
    issuer    = "https://${var.issuer_host}/${aws_cognito_user_pool.this.id}"
    client_id = aws_cognito_user_pool_client.portal.id
  }
}

resource "aws_cognito_user_pool" "this" {
  name                     = "portal-demo"
  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]

  # People are added, not signed up: which products they get is a decision.
  admin_create_user_config {
    allow_admin_create_user_only = true
  }

  password_policy {
    minimum_length    = 12
    require_lowercase = true
    require_uppercase = true
    require_numbers   = true
    require_symbols   = false
  }
}

resource "aws_cognito_user_pool_client" "portal" {
  name                          = "portal"
  user_pool_id                  = aws_cognito_user_pool.this.id
  generate_secret               = false
  explicit_auth_flows           = ["ALLOW_USER_SRP_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]
  prevent_user_existence_errors = "ENABLED"
}

module "site" {
  source = "../../modules/static-site"
  name   = "portal-demo"
}

# The registry: its table holds a row for each deployed UI, its API lists the caller's.
module "registry" {
  source         = "../../modules/http-api"
  name           = "portal-demo-registry"
  dist           = "${path.module}/../api/dist"
  routes         = ["GET /apps"]
  table_actions  = ["dynamodb:Scan"]
  auth           = local.auth
  allowed_origin = local.origin
}

resource "aws_ssm_parameter" "published" {
  for_each = {
    "auth/user_pool_id" = aws_cognito_user_pool.this.id
    "auth/issuer"       = local.auth.issuer
    "auth/client_id"    = local.auth.client_id
    "portal/origin"     = local.origin
    "registry/table"    = module.registry.table_name
  }
  name  = "/portal-demo/${each.key}"
  type  = "String"
  value = each.value
}

output "user_pool_id" {
  value = aws_cognito_user_pool.this.id
}

output "client_id" {
  value = aws_cognito_user_pool_client.portal.id
}

output "api_url" {
  value = module.registry.url
}

output "app_id" {
  value = module.site.app_id
}

output "url" {
  value = local.origin
}
