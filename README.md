# DevOps Take-Home Assessment — Production Node.js Service, CI/CD, IaC, Kubernetes & Observability

A modular, security-hardened DevOps platform for a containerized Node.js Express microservice featuring Prometheus metrics, Pino structured JSON logging, GitHub Actions CI/CD with OIDC & automated rollback, AWS Terraform Infrastructure as Code, Kubernetes deployment manifests, a 6-component Grafana/Prometheus/Loki observability stack, and Linux host health automation.

---

## Repository Structure

```text
.
├── app/                          # Node.js Express service, unit tests, ESLint, Dockerfile
├── .github/workflows/            # Pull Request CI (lint/test/Trivy) & Main CD (OIDC/ECR/SSM)
├── terraform/                    # AWS EC2, VPC SG, IAM, ECR, CloudWatch Logs, S3 backend
│   ├── environments/             # staging.tfvars & production.tfvars
│   └── templates/                # EC2 user_data bootstrap template
├── k8s/                          # Kubernetes Deployment, Service, Ingress, ConfigMap, Secret template, HPA
├── monitoring/                   # Prometheus, Alert rules, Loki, Grafana Alloy & provisioned dashboards
├── scripts/                      # system_health.sh + cron & systemd timer units
├── src/                          # Optional React viewer UI used while drafting (not part of the deployed service)
├── docker-compose.yml            # App container on port 8080 with resource limits & healthcheck
├── docker-compose.monitoring.yml # 6-component observability stack (only Grafana exposed on :3000)
├── .env.example                  # Template for all required runtime & Grafana credentials
├── .gitignore                    # Protects .env, Terraform state/secrets, and generated logs
└── README.md
```

---

## Architecture Diagrams

### 1. Code Commit → CI → ECR → EC2 Deployment & Rollback Flow

```mermaid
flowchart LR
    Dev[Developer Push / PR] --> PR{Pull Request CI}
    PR -->|ESLint + Vitest + Coverage| Gate1[Code Quality Gate]
    PR -->|Hadolint + ShellCheck| Gate2[Infra Lint Gate]
    Gate1 & Gate2 --> Trivy[Docker Build + Trivy CRITICAL Scan]

    Dev -->|Merge to main| MainCD[Main Branch Workflow]
    MainCD --> OIDC[AWS Auth via GitHub OIDC]
    OIDC --> Buildx[Multi-Arch Buildx: amd64 + arm64]
    Buildx -->|Tags: vSemver-SHA & vSemver| ECR[(Amazon ECR)]
    ECR --> SSM[AWS SSM RunShellScript on EC2]
    SSM --> Deploy[Pull & Start Container]
    Deploy --> Smoke{GET /health Smoke Test}
    Smoke -->|200 OK| Done[Deployment Complete]
    Smoke -->|Failed| Rollback[Auto-Rollback to Previous Image Tag]
```

### 2. Kubernetes Deployment Flow

```mermaid
flowchart TB
    Client[Client Traffic] --> Ing[Ingress: devops-app.local / port-forward]
    Ing --> Svc[ClusterIP Service :80 -> :8080]
    Svc --> Pod1[Pod 1: non-root 10001, readOnlyRootFS]
    Svc --> Pod2[Pod 2: non-root 10001, readOnlyRootFS]
    CM[ConfigMap: devops-app-config] -.-> Pod1 & Pod2
    Sec[Secret: devops-app-secrets] -.-> Pod1 & Pod2
    HPA[HPA: 2..6 replicas @ 70% CPU] -->|Scales| Pod1 & Pod2
```

### 3. Observability Metrics & Logs Flow

```mermaid
flowchart LR
    App[devops-app :8080] -->|/metrics| Prom[Prometheus v3.2.1 - 15d retention]
    App -->|stdout JSON| Sock[/var/run/docker.sock/]
    Node[Node Exporter v1.9.0] -->|host metrics| Prom
    cAdv[cAdvisor v0.52.1] -->|container cgroups| Prom
    Prom -->|alerts.yml| Alerts[5 Alerting Rules]

    Sock --> Alloy[Grafana Alloy v1.7.5]
    Alloy -->|Parses level & path labels| Loki[Loki v3.4.2 - 168h retention]

    Prom --> Grafana[Grafana 11.5.2 :3000]
    Loki --> Grafana
    Grafana --> D1[Application + Logs Dashboard]
    Grafana --> D2[Host Dashboard]
    Grafana --> D3[Containers Dashboard]
```

---

## Prerequisites

- **Node.js** `>= 22.14.0` and **npm** `>= 10`
- **Docker** & **Docker Compose v2** (`docker compose`)
- **ShellCheck** & **Hadolint** (optional locally; enforced in PR CI)
- **Terraform** `>= 1.6.0` and **AWS CLI v2** (for AWS provisioning)
- **kubectl** and **kind** / **minikube** / **k3d** (for local Kubernetes)

---

## Step-by-Step Quickstart

### 1. Run Application + Observability Stack Locally

```bash
# 1. Create your local .env from the template (never commit .env)
cp .env.example .env

# 2. Build and start the app + all 6 observability components
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d --build

# 3. Verify application endpoints
curl -s http://localhost:8080/
curl -s http://localhost:8080/health
curl -s http://localhost:8080/metrics | head -n 20
```

**Access Grafana:**
- URL: `http://localhost:3000`
- Credentials: `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD` from your `.env` file.
- Pre-provisioned dashboards are located under **Dashboards → DevOps Assessment**:
  1. **Application Overview & Logs** (request rate, error rate, p50/p95/p99 latency, side-by-side Loki logs filterable by `level` and `path`)
  2. **Host System Metrics (Node Exporter)** (CPU, memory, disk, network)
  3. **Container Resource Usage (cAdvisor)** (per-container CPU, working-set memory, memory vs configured limits)

> Note: Prometheus (`9090`), Loki (`3100`), Alloy (`12345`), Node Exporter (`9100`), and cAdvisor (`8080`) do **not** publish host ports—only Grafana (`3000`) and the app (`8080`) are reachable from the host.

**Stop the stack:**
```bash
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml down
```

### 2. Docker Image Size

The image is a two-stage build on the pinned base `node:22.14.0-alpine3.21`: stage `deps` runs `npm ci --omit=dev`, stage `runtime` adds only `node_modules`, `package.json` and `src/`, then drops to UID/GID `10001`.

Read the exact size of your build with:

```bash
docker images devops-assessment-app:1.0.0 --format '{{.Repository}}:{{.Tag}} {{.Size}}'
```

| Item | Value |
| :--- | :--- |
| Base image | `node:22.14.0-alpine3.21` (pinned tag) |
| Final image size | Not measured in this repository snapshot (Docker was not available on the author's machine). Expected range: **~135–150 MB**. Paste the output of the command above here after your first build. |
| User | `10001:10001` (non-root) |
| Healthcheck | Node `fetch` against `/health`, 30s interval |
| OCI labels | `title`, `description`, `version`, `revision`, `created`, `base.name` |

### 3. Run Unit Tests & Linter

```bash
cd app
npm ci
npm run lint
npm run test:coverage
```

(From the repository root, `npm test`, `npm run test:coverage`, and `npm run lint` are also wired to execute the `app/` test and lint suites.)

### 4. Run Linux System Health Automation (`scripts/system_health.sh`)

```bash
# Standard human-readable output + append to health_log.txt
./scripts/system_health.sh

# Structured JSON output with custom warning thresholds
./scripts/system_health.sh --cpu 75 --mem 80 --disk 85 --json

# Help & options
./scripts/system_health.sh --help

# ShellCheck verification
shellcheck -S warning scripts/system_health.sh
```

**Install 5-minute scheduling (choose either cron or systemd):**
- **Cron:**
  ```bash
  sudo mkdir -p /opt/devops-assessment/scripts
  sudo cp scripts/system_health.sh /opt/devops-assessment/scripts/
  sudo cp scripts/cron/system-health.cron /etc/cron.d/devops-system-health
  ```
- **systemd Timer:**
  ```bash
  sudo mkdir -p /opt/devops-assessment/scripts
  sudo cp scripts/system_health.sh /opt/devops-assessment/scripts/
  sudo cp scripts/systemd/system-health.service /etc/systemd/system/
  sudo cp scripts/systemd/system-health.timer /etc/systemd/system/
  sudo systemctl daemon-reload
  sudo systemctl enable --now system-health.timer
  systemctl list-timers --all | grep system-health
  ```

### 5. Provision AWS Infrastructure with Terraform (`terraform/`)

First, ensure your remote state S3 bucket and DynamoDB lock table exist (one-time bootstrap):
```bash
aws s3api create-bucket --bucket <YOUR_TF_STATE_BUCKET> --region us-east-1
aws s3api put-bucket-versioning --bucket <YOUR_TF_STATE_BUCKET> --versioning-configuration Status=Enabled
aws dynamodb create-table \
  --table-name devops-assessment-tf-locks \
  --attribute-definitions AttributeName=LockID,AttributeType=S \
  --key-schema AttributeName=LockID,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --region us-east-1
```

Then initialize, plan, and apply for `staging` or `production`:
```bash
cd terraform

terraform init \
  -backend-config="bucket=<YOUR_TF_STATE_BUCKET>" \
  -backend-config="key=devops-assessment/staging/terraform.tfstate" \
  -backend-config="region=us-east-1" \
  -backend-config="dynamodb_table=devops-assessment-tf-locks"

terraform plan -var-file="environments/staging.tfvars"
terraform apply -var-file="environments/staging.tfvars"
```

To deploy `production`, re-initialize with `-reconfigure` pointing to `key=devops-assessment/production/terraform.tfstate` and pass `-var-file="environments/production.tfvars"`.

### 6. GitHub Actions CI/CD Secrets & Variables

Configure these in **GitHub Repository → Settings → Secrets and variables → Actions** (zero hardcoded credentials exist in the repo):

| Type | Name | Description |
| :--- | :--- | :--- |
| **Secret** | `AWS_ROLE_ARN` | IAM Role ARN trusted by GitHub OIDC (`terraform output github_actions_role_arn` when `github_repository` is set) |
| **Secret** | `EC2_INSTANCE_ID` | Target EC2 instance ID (`terraform output instance_id`) |
| **Variable** | `AWS_REGION` | AWS region, e.g. `us-east-1` |
| **Variable** | `ECR_REPOSITORY` | ECR repository name, e.g. `devops-assessment-production-app` |
| **Variable** | `CLOUDWATCH_LOG_GROUP` | CloudWatch Log Group name, e.g. `/aws/ec2/devops-assessment-production` |
| **Variable** | `DEPLOY_ENVIRONMENT` | Target environment label (`staging` or `production`) |

### 7. Deploy to Kubernetes (`k8s/`) & Zero-Downtime Rolling Update / Rollback

```bash
# 1. Build image and load into your local cluster (example for kind)
docker build -t devops-assessment-app:1.0.0 ./app
kind load docker-image devops-assessment-app:1.0.0

# 2. Create the Secret out-of-band (never commit real secrets to Git)
kubectl create secret generic devops-app-secrets \
  --from-literal=SESSION_SIGNING_KEY="$(openssl rand -hex 32)"

# 3. Apply all manifests via Kustomize
kubectl apply -k k8s/
kubectl rollout status deployment/devops-app

# 4. Access the service (Ingress or port-forward fallback)
kubectl port-forward svc/devops-app 8080:80
curl -s http://localhost:8080/health
```

> **HPA needs the metrics API.** `kind`, `k3d` and `minikube` do not ship it by default, so the HPA shows `<unknown>` targets until you install it:
> ```bash
> kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
> # kind/k3d use self-signed kubelet certs, so allow insecure TLS for the test cluster only
> kubectl -n kube-system patch deployment metrics-server --type=json \
>   -p='[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'
> kubectl get hpa devops-app
> ```

**Zero-downtime Rolling Update & Rollback Demo:**
```bash
# Build v1.1.0 and load into cluster
docker build --build-arg APP_VERSION=1.1.0 -t devops-assessment-app:1.1.0 ./app
kind load docker-image devops-assessment-app:1.1.0

# Trigger RollingUpdate (maxSurge: 1, maxUnavailable: 0)
kubectl set image deployment/devops-app devops-app=devops-assessment-app:1.1.0
kubectl set env configmap/devops-app-config APP_VERSION=1.1.0
kubectl rollout status deployment/devops-app
kubectl rollout history deployment/devops-app

# Roll back immediately to the previous healthy revision
kubectl rollout undo deployment/devops-app
kubectl rollout status deployment/devops-app
```

---

## Design Decisions

1. **Distroless vs. Alpine (`node:22.14.0-alpine3.21`)**:
   I selected a pinned multi-stage **Alpine** runtime (`node:22.14.0-alpine3.21`) with a dedicated non-root user (`10001:10001`) instead of `gcr.io/distroless/nodejs22-debian12:nonroot`. Alpine avoids shipping build toolchains while keeping an explicit Docker `HEALTHCHECK` and lightweight `node` binary diagnostics simple and ~135–145 MB total size. Switching to distroless in regulated environments removes `/bin/sh` and `apk` entirely (~115 MB) at the expense of shell-based container debugging.
2. **EC2 vs. ECS vs. EKS**:
   For this single-service scope and AWS Free Tier requirement, a single `t2.micro` EC2 instance running Docker behind SSM deployment minimizes cost ($0/mo within Free Tier) and operational complexity. For multi-service production workloads, **ECS Fargate** removes host OS patching while keeping IAM task roles simple; **EKS** is justified once you have multiple teams, custom ingress/service-mesh routing, or heterogeneous autoscaling needs.
3. **Image Tagging & Secrets Strategy**:
   CI tags every release image with both an immutable commit-qualified tag (`v<semver>-<short-sha>`) and semantic tag (`v<semver>`), never relying on `latest` alone. ECR repositories enforce `image_tag_mutability = "IMMUTABLE"`. Credentials never touch Git: GitHub Actions authenticates to AWS via short-lived OIDC tokens, EC2 pulls from ECR via its IAM Instance Profile, `.env` is gitignored, and Kubernetes uses an out-of-band `Secret` (with `secret.example.yaml` documenting External Secrets Operator / AWS Secrets Manager CSI Driver for production).
4. **Loki Log Label Cardinality**:
   Grafana Alloy parses Pino's JSON output and promotes **only** `level` (`info`/`warn`/`error`) and normalized `path` (`/`, `/health`, `/metrics`, `/unmatched`) into Loki stream labels. High-cardinality fields such as `request_path` (arbitrary query strings or 404 paths), `timestamp`, and `latency_ms` stay inside the log line and are queried at read time via `| json`. This prevents Loki index chunk explosion.
5. **Alerting Thresholds & `for` Durations**:
   - `AppInstanceDown` (`up == 0`, `for: 1m`): avoids paging on a single missed 15s scrape during container restarts while alerting within 1 minute of real downtime.
   - `HighHttpErrorRate` (`> 5%` over `5m`, `for: 2m`): filters out single transient 404/5xx blips while catching sustained regressions quickly.
   - `HostDiskUsageHigh` (`> 80%`, `for: 5m`): provides ample runway to prune images/logs before reaching 100% disk lockup.
   - `ContainerMemoryNearLimit` (`> 85%` of `container_spec_memory_limit_bytes`, `for: 3m`): catches memory leaks before the Linux OOM killer terminates the container.
   - `HighRequestLatencyP95` (`> 500ms` over `5m`, `for: 3m`): detects event-loop blocking or downstream slowdowns early.
6. **cAdvisor & Node Exporter Mounts and Privileges**:
   - **Node Exporter** uses `pid: host` and read-only mounts (`/proc:/host/proc:ro`, `/sys:/host/sys:ro`, `/:/rootfs:ro,rslave`) so it can read real host CPU, memory, and filesystem stats without modifying host files.
   - **cAdvisor** requires `privileged: true`, `/dev/kmsg`, and read-only mounts (`/`, `/var/run`, `/sys`, `/var/lib/docker`, `/dev/disk`) to inspect Linux cgroup v1/v2 accounting across all Docker containers.
   - **Grafana Alloy** mounts `/var/run/docker.sock:ro` and `/var/lib/docker/containers:ro` strictly read-only for Docker container discovery and stdout log tailing.
   - **Mitigation**: None of these three agents publish host ports; all traffic stays on `monitoring_internal`.
7. **Production Changes for Amazon EKS**:
   Moving `k8s/` to production EKS requires: (a) **IRSA / EKS Pod Identity** for IAM access; (b) **AWS Load Balancer Controller** with ACM TLS certificates on Ingress; (c) **External Secrets Operator** syncing secrets from AWS Secrets Manager; (d) **PodDisruptionBudget** (`minAvailable: 1`) + `topologySpreadConstraints` across Availability Zones; (e) **NetworkPolicies** restricting pod ingress/egress; and (f) **kube-prometheus-stack** + Loki S3 backend with cluster autoscaling (Karpenter).

---

## Deployment & Rollback Strategy + Evidence Placeholders

- **EC2 CI/CD Strategy**: On merge to `main`, GitHub Actions builds and pushes an immutable `v<semver>-<sha>` image, records the running container image on EC2 via AWS SSM, launches the new container, and polls `GET /health` up to 12 times (60s total). Any failure triggers automatic rollback to the recorded previous image tag and exits non-zero.
- **Kubernetes Strategy**: `RollingUpdate` (`maxSurge: 1`, `maxUnavailable: 0`) ensures the new Pod passes its `/health` `readinessProbe` before an old Pod receives `SIGTERM` and drains in-flight requests cleanly.

### Live Verification Captures

#### 1. Verified Locally (Unit Tests, Live Express Service & `system_health.sh`)

- **Vitest Coverage (`npm --prefix app run test:coverage`)**:
  ```text
   ✓ tests/app.test.js (8 tests) 114ms
   % Coverage report from v8
  ------------|---------|----------|---------|---------|-------------------
  File        | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
  ------------|---------|----------|---------|---------|-------------------
  All files   |   98.86 |    91.42 |    87.5 |   98.86 |
   app.js     |   98.19 |    86.36 |   66.66 |   98.19 | 97-98
   config.js  |     100 |      100 |     100 |     100 |
   logger.js  |     100 |      100 |     100 |     100 |
   metrics.js |     100 |      100 |     100 |     100 |
  ```

- **Live HTTP Endpoints, Prometheus Metrics, Pino JSON Logs & `SIGTERM` Drain**:
  ```text
  $ curl -fsS http://127.0.0.1:18080/
  {"message":"Hello from DevOps Task!","status":"running","version":"1.0.0"}

  $ curl -fsS http://127.0.0.1:18080/health
  {"status":"healthy","version":"1.0.0","environment":"verification","uptime_seconds":1}

  $ curl -fsS http://127.0.0.1:18080/metrics | grep -E "^(http_requests_total|http_errors_total|http_request_duration_seconds_count)"
  http_requests_total{method="GET",path="/",status_code="200"} 1
  http_requests_total{method="GET",path="/health",status_code="200"} 1
  http_requests_total{method="GET",path="/unmatched",status_code="404"} 1
  http_errors_total{method="GET",path="/unmatched",status_code="404"} 1
  http_request_duration_seconds_count{method="GET",path="/",status_code="200"} 1
  http_request_duration_seconds_count{method="GET",path="/health",status_code="200"} 1
  http_request_duration_seconds_count{method="GET",path="/unmatched",status_code="404"} 1
  ```
  ```json
  {"level":"info","timestamp":"2026-12-10T18:57:14.262Z","environment":"verification","version":"1.0.0","port":18080,"message":"server listening"}
  {"level":"info","timestamp":"2026-12-10T18:57:14.911Z","environment":"verification","version":"1.0.0","method":"GET","path":"/","request_path":"/","status_code":200,"latency_ms":6.648,"message":"request completed"}
  {"level":"warn","timestamp":"2026-12-10T18:57:14.945Z","environment":"verification","version":"1.0.0","method":"GET","path":"/unmatched","request_path":"/unknown","status_code":404,"latency_ms":1.057,"message":"request returned client error"}
  {"level":"info","timestamp":"2026-12-10T18:57:14.970Z","environment":"verification","version":"1.0.0","signal":"SIGTERM","message":"graceful shutdown initiated, draining connections"}
  {"level":"info","timestamp":"2026-12-10T18:57:14.970Z","environment":"verification","version":"1.0.0","signal":"SIGTERM","message":"HTTP server closed cleanly"}
  ```

- **Linux Health Script (`./scripts/system_health.sh`)**:
  ```text
  ====================================================================
  [2026-12-10T18:57:08Z] host=localhost status=HEALTHY cpu=1.2% mem=21.7% (889/4096 MiB) max_disk=1% load=0.00,0.00,0.00
  Filesystems:
    - mount=/ fs=none used=1% (485340/395674020 KiB)
  Top 5 Processes by Memory:
    - pid=2624 cmd=node mem=6.1% cpu=0.3%
  ```

#### 2. Evidence to Collect and Paste Before Submitting

The repository ships the code for every step. The evidence below needs a machine with Docker, AWS and Kubernetes access. Run each command, then add the screenshot or paste the output for that row.

| Evidence | File or link | How to capture |
| :--- | :--- | :--- |
| Application dashboard | `docs/images/grafana-application-dashboard.png` | Open `http://localhost:3000` after `docker compose up`, screenshot the **Application Overview & Logs** dashboard |
| Host dashboard | `docs/images/grafana-host-dashboard.png` | Screenshot the **Host System Metrics** dashboard |
| Containers dashboard | `docs/images/grafana-containers-dashboard.png` | Screenshot the **Container Resource Usage** dashboard |
| Docker image size | Section 2 of this README | `docker images devops-assessment-app:1.0.0 --format '{{.Size}}'` |
| Pull Request CI run | Actions tab link | Push a branch and open a PR, then copy the run URL |
| Main deploy run | Actions tab link | Merge to `main`, copy the run URL of the `Build, Push & Deploy to EC2` workflow |
| Terraform plan / apply | Code block below | `terraform plan -var-file="environments/staging.tfvars"` |
| Terraform destroy | Code block below | `terraform destroy -var-file="environments/staging.tfvars"` |
| Rolling update + rollback | Code block below | `kubectl rollout status`, `kubectl rollout history`, `kubectl rollout undo` on `kind` |

```text
# Paste Terraform plan / apply / destroy output here
```

```text
# Paste kubectl rollout status / history / undo output here
```

### Incident Investigation Walkthrough

> *"An error spike appears on the Application dashboard. How do you find the cause using these tools?"*

1. **Scope the blast radius on the Application Dashboard**: Check the **Error Rate (%)** and **Request Rate & Error Rate** panels to see whether the spike consists of `4xx` or `5xx` responses, which normalized `path` is affected, and whether **p95/p99 latency** rose simultaneously (indicating timeouts/resource starvation vs. fast application exceptions).
2. **Pivot directly to correlated logs in the Loki panel**: In the **Application Structured Logs (Loki)** panel right next to the metrics, filter the `level` template variable to `error` (or `warn`) and `path` to the failing route. Inspect `request_path`, `status_code`, `latency_ms`, and `err` message in the JSON details to pinpoint the failing endpoint or payload.
3. **Check container & host saturation**: Switch to the **Containers** dashboard to verify whether `devops-app` hit its `256M` memory limit (approaching 100% / OOMKill restarts) or CPU throttling (`0.50` cores). Then check the **Host** dashboard for host-level disk exhaustion (`> 80%`) or memory pressure.
4. **Mitigate & recover**: If a recent deployment introduced the regression, immediately execute `kubectl rollout undo deployment/devops-app` (Kubernetes) or re-run the previous immutable ECR tag via SSM (EC2), confirm `Error Rate (%)` drops back to `0%` on the Application dashboard, and open a root-cause fix PR covered by a regression unit test.

---

## Security Considerations

- **Zero static AWS keys**: GitHub Actions uses OIDC; EC2 uses an IAM Instance Profile scoped to a single ECR repository and CloudWatch Log Group.
- **Zero public SSH**: EC2 security group exposes only application port `8080`; management and deployments run over encrypted AWS Systems Manager (SSM). IMDSv2 is enforced (`http_tokens = "required"`) and EBS volumes are encrypted.
- **Container least privilege**: Non-root UID `10001`, `readOnlyRootFilesystem: true` (Compose & K8s), `cap_drop: [ALL]`, `no-new-privileges: true`, and `x-powered-by` disabled.
- **Supply chain & pipeline gates**: Pinned base/monitoring versions, `npm ci --omit=dev --ignore-scripts`, Hadolint, ShellCheck, and Trivy scanning failing on `CRITICAL` CVEs.
- **Network isolation**: Monitoring backends have no published host ports; only Grafana (`:3000`) and the app (`:8080`) are exposed.

---

## Rough Monthly AWS Cost Estimate (`us-east-1`)

| Resource | Configuration | AWS Free Tier (Months 1–12) | Post-Free Tier Estimate |
| :--- | :--- | :--- | :--- |
| **EC2 (`t2.micro`)** | 1 vCPU, 1 GiB RAM, 730 hrs/mo | $0.00 (750 hrs/mo free) | ~$8.47 / mo |
| **EBS (`gp3`, 16 GB)** | Encrypted root volume | $0.00 (30 GB free) | ~$1.28 / mo |
| **Amazon ECR** | ~200 MB image storage (lifecycle=10) | $0.00 (500 MB free) | ~$0.02 / mo |
| **CloudWatch Logs** | ~1 GB/mo ingestion + 14–30d retention | $0.00 (5 GB free) | ~$0.53 / mo |
| **S3 + DynamoDB (TF State)** | < 10 MB state + on-demand lock | ~$0.00 | ~$0.05 / mo |
| **Data Transfer Out** | ~5 GB/mo | $0.00 (100 GB free) | ~$0.45 / mo |
| **Total Estimated Cost** | | **~$0.00 / mo** | **~$10.80 / mo** |

---

## What I Would Improve With More Time

- Add a reverse proxy / TLS termination layer (Caddy or ALB + ACM) in front of both the application and Grafana with SSO/OAuth authentication.
- Integrate **Prometheus Alertmanager** with Slack/PagerDuty routing and inhibition rules.
- Add automated Kubernetes integration tests in CI using `kind` + `kubeconform` + `k6` load testing to exercise HPA scaling and `kubectl rollout undo`.
- Add Terraform static security scanning (`tfsec` / `checkov` / `terraform validate`) to the PR CI workflow.

---

## AI Tools Usage Note

AI coding assistance was used to accelerate boilerplate generation across Express instrumentation, Terraform HCL, Kubernetes manifests, Grafana dashboard JSON schemas, and documentation. All architectural choices, security controls (OIDC, IMDSv2, least-privilege IAM, non-root containers, Loki low-cardinality labeling), thresholds, and verification checks (`eslint`, `vitest`, `bash -n`, script execution, and Compose/YAML syntax checks) were reviewed and validated against the repository code.
