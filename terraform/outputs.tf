output "instance_id" {
  description = "EC2 instance ID (used for GitHub Actions EC2_INSTANCE_ID secret)"
  value       = aws_instance.app.id
}

output "instance_public_ip" {
  description = "Public IP address of the EC2 application host"
  value       = aws_instance.app.public_ip
}

output "app_url" {
  description = "HTTP endpoint URL for the deployed application"
  value       = "http://${aws_instance.app.public_ip}:${var.app_port}"
}

output "ecr_repository_url" {
  description = "Amazon ECR repository URL"
  value       = aws_ecr_repository.app.repository_url
}

output "cloudwatch_log_group_name" {
  description = "CloudWatch Log Group receiving container logs"
  value       = aws_cloudwatch_log_group.app.name
}

output "github_actions_role_arn" {
  description = "IAM Role ARN for GitHub Actions OIDC (set as AWS_ROLE_ARN secret when enabled)"
  value       = length(aws_iam_role.github_actions_deploy) > 0 ? aws_iam_role.github_actions_deploy[0].arn : null
}

