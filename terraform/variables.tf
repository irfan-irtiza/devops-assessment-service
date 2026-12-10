variable "aws_region" {
  description = "AWS region to deploy infrastructure into"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Project prefix used for resource naming and tagging"
  type        = string
  default     = "devops-assessment"
}

variable "environment" {
  description = "Deployment environment name (e.g. staging, production)"
  type        = string

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "Environment must be either 'staging' or 'production'."
  }
}

variable "instance_type" {
  description = "EC2 instance type (t2.micro or t3.micro are AWS Free Tier eligible)"
  type        = string
  default     = "t2.micro"
}

variable "app_port" {
  description = "TCP port the containerized Node.js application listens on"
  type        = number
  default     = 8080
}

variable "app_version" {
  description = "Application image tag to pull on initial EC2 bootstrap"
  type        = string
  default     = "v1.0.0"
}

variable "allowed_app_cidrs" {
  description = "CIDR blocks allowed to reach the application HTTP port"
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "log_retention_days" {
  description = "CloudWatch Logs retention period in days"
  type        = number
  default     = 14
}

variable "github_repository" {
  description = "Optional GitHub org/repo (e.g. myorg/myrepo) to enable GitHub OIDC IAM role creation"
  type        = string
  default     = ""
}
