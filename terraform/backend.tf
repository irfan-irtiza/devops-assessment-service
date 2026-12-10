# Remote state backend in S3 with encryption and DynamoDB state locking.
# Initialize with environment-specific backend config:
#   terraform init -backend-config="bucket=<YOUR_STATE_BUCKET>" \
#                  -backend-config="key=devops-assessment/<env>/terraform.tfstate" \
#                  -backend-config="region=us-east-1" \
#                  -backend-config="dynamodb_table=<YOUR_LOCK_TABLE>"
terraform {
  backend "s3" {
    encrypt = true
    # For Terraform >= 1.10, native S3 locking (`use_lockfile = true`) can
    # also replace DynamoDB, or pass `dynamodb_table` via -backend-config.
  }
}
