# hr.2earl.com: EU-hosted D1 database for HR, recruiting, and people operations.
# The Worker's hostname (hr.2earl.com) is attached by `wrangler deploy` (custom domain), not here.
terraform {
  required_version = ">= 1.9"
  required_providers {
    cloudflare = { source = "cloudflare/cloudflare", version = "~> 5.0" }
  }
  cloud {
    organization = "2earl"
    workspaces { name = "hr" }
  }
}

provider "cloudflare" {}

variable "account_id" {
  type    = string
  default = "304c2b77d734c688c8309d5a535f561a"
}

resource "cloudflare_d1_database" "hr" {
  account_id       = var.account_id
  name             = "hr"
  jurisdiction     = "eu"
  read_replication = { mode = "disabled" }
}

output "d1_database_id" {
  value = cloudflare_d1_database.hr.id
}
