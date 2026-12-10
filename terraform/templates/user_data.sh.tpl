#!/usr/bin/env bash
set -euo pipefail

dnf update -y
dnf install -y docker awscli

systemctl enable --now docker
systemctl enable --now amazon-ssm-agent || true

# Authenticate with Amazon ECR using the EC2 instance IAM profile
aws ecr get-login-password --region "${aws_region}" | \
  docker login --username AWS --password-stdin "${ecr_registry}"

IMAGE_URI="${ecr_registry}/${ecr_repository}:${image_tag}"

# Pull and start container if initial image already exists in ECR;
# otherwise GitHub Actions SSM deployment will start it on first push to main.
if docker pull "$${IMAGE_URI}"; then
  docker rm -f devops-app 2>/dev/null || true
  docker run -d \
    --name devops-app \
    --restart unless-stopped \
    -p "${app_port}:${app_port}" \
    -e PORT="${app_port}" \
    -e LOG_LEVEL=info \
    -e ENVIRONMENT="${environment}" \
    -e APP_VERSION="${image_tag}" \
    --log-driver=awslogs \
    --log-opt awslogs-region="${aws_region}" \
    --log-opt awslogs-group="${log_group_name}" \
    --log-opt awslogs-stream="devops-app" \
    "$${IMAGE_URI}"
else
  echo "Initial image $${IMAGE_URI} not found yet in ECR; awaiting CI/CD push."
fi
