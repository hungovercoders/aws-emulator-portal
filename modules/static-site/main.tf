# An Amplify Hosting app that scripts/deploy.mjs uploads a built UI to.
terraform {
  required_providers {
    aws = { source = "hashicorp/aws" }
  }
}

variable "name" {
  type = string
}

variable "allowed_origin" {
  description = "Another site that may load this one's scripts: the portal, for a product's UI."
  type        = string
  default     = null
}

variable "tags" {
  type    = map(string)
  default = {}
}

resource "aws_amplify_app" "this" {
  name     = var.name
  platform = "WEB"
  tags     = var.tags

  custom_headers = var.allowed_origin == null ? null : yamlencode({
    customHeaders = [
      { pattern = "**/*", headers = [{ key = "Access-Control-Allow-Origin", value = var.allowed_origin }] },
      # Its name never changes, so a cached copy would hide a new deployment.
      { pattern = "remoteEntry.js", headers = [{ key = "Cache-Control", value = "no-cache" }] },
    ]
  })
}

resource "aws_amplify_branch" "main" {
  app_id      = aws_amplify_app.this.id
  branch_name = "main"
  stage       = "PRODUCTION"
  tags        = var.tags
}

output "app_id" {
  value = aws_amplify_app.this.id
}

output "url" {
  value = "https://${aws_amplify_branch.main.branch_name}.${aws_amplify_app.this.id}.amplifyapp.com"
}
