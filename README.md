# DevOps Engineer Assessment — Node.js service, CI/CD, Terraform, Kubernetes, observability

A small Node.js (Express) service, taken from source to a deployed, observable state: multi-stage Docker image, GitHub Actions pipeline with security gates and automated rollback, AWS infrastructure in Terraform, Kubernetes manifests, a Prometheus/Grafana/Loki stack provisioned from files, and a Bash host-health script.

The service exposes three endpoints, reads all configuration from environment variables, writes JSON logs to stdout, and drains connections on `SIGTERM`.

| Method | Path | Response |
| :--- | :--- | :--- |
| GET | `/` | `{"message":"Hello from DevOps Task!","status":"running","version":"1.0.0"}` |
| GET | `/health` | `200` when healthy, `503` while shutting down |
| GET | `/metrics` | Prometheus text format: `http_requests_total`, `http_errors_total`, `http_request_duration_seconds` (histogram), plus Node process metrics |

## Repository layout

```text
app/                          Express service, unit tests, ESLint, Dockerfile, .dockerignore
.github/workflows/            pr.yml (checks) and main.yml (build, push, deploy, rollback)
terraform/                    EC2, security group, IAM, ECR, CloudWatch Logs, S3 backend
terraform/environments/       staging.tfvars and production.tfvars
k8s/                          Deployment, Service, Ingress, ConfigMap, HPA, PDB, NetworkPolicy
monitoring/                   Prometheus rules, Loki config, Alloy config, Grafana provisioning
scripts/                      system_health.sh, cron entry, systemd service and timer
docker-compose.yml            Application on :8080 with limits, healthcheck, read-only root FS
docker-compose.monitoring.yml Six-component observability stack, only Grafana published
docs/images/                  Dashboard screenshots for this README
```

## Prerequisites

- Node.js 22 and npm 10
- Docker Engine with Compose v2 (`docker compose`)
- Terraform 1.6 or newer, AWS CLI v2 (only for the AWS step)
- kubectl and kind (only for the Kubernetes step)

## 1. Run locally: application and monitoring stack

```bash
cp .env.example .env        # then edit GRAFANA_ADMIN_PASSWORD
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d --build
```

Check the service:

```bash
curl -s http://localhost:8080/
curl -s http://localhost:8080/health
curl -s http://localhost:8080/metrics | head -n 20
```

Grafana is at `http://localhost:3000`. Log in with `GRAFANA_ADMIN_USER` and `GRAFANA_ADMIN_PASSWORD` from `.env`. Three dashboards are provisioned from `monitoring/grafana/dashboards/` into the folder **DevOps Assessment**:

1. **Application Overview & Logs** — request rate, error rate, p50/p95/p99 latency, and a Loki log panel on the same screen.
2. **Host System Metrics (Node Exporter)** — CPU, memory, disk, network.
3. **Container Resource Usage (cAdvisor)** — per-container CPU, memory, and memory against the configured limit.

Only Grafana is published to the host. Prometheus, Loki, Alloy, Node Exporter and cAdvisor stay on the internal Docker networks. To query Prometheus without exposing it, use **Grafana → Explore → Prometheus**, for example `up{job="devops-app"}` or `ALERTS`. Same for logs: **Explore → Loki**, query `{compose_service="app"} | json`.

Stop the stack:

```bash
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml down
```

### Dashboard screenshots

![Application dashboard with request rate, error rate, latency quantiles and Loki logs](docs/images/application-dashboard.png)

*Application dashboard. The preparation machine had no Docker, so this capture comes from the same components running as native processes: the service, Prometheus 3.2.1, Loki 3.4.2 and Grafana 11.5.2, using the repository's own `monitoring/prometheus/alerts.yml`, provisioning files and dashboard JSON. Prometheus scraped the service directly. The log lines are the service's real stdout, pushed to Loki with the `level` and `path` labels the Alloy config creates, because Alloy's Docker discovery needs a Docker socket. Error traffic in this capture is a deliberate low rate of 404s.*

The Host and Containers dashboards need Node Exporter and cAdvisor, which only run as containers, so they have no capture yet. After `docker compose up`, take all three and still save them as:

| Dashboard | File to save |
| :--- | :--- |
| Application Overview & Logs | `docs/images/application-dashboard.png` (replace the file above) |
| Host System Metrics | `docs/images/host-dashboard.png` |
| Container Resource Usage | `docs/images/containers-dashboard.png` |

Then add an image link for the two new files next to the existing one.

**Walkthrough — "an error spike appears on the Application dashboard, how do you find the cause?"**

1. On **Application Overview & Logs**, read the error-rate panel to see whether the spike is 4xx or 5xx, which `path` is affected, and whether latency rose at the same time. Latency plus errors points at saturation; errors with flat latency points at an application fault.
2. Use the Loki panel on the same dashboard. Filter `level` to `error` and `path` to the failing route. The JSON detail has `status_code`, `request_path`, `latency_ms` and the error message.
3. Open **Container Resource Usage** to check whether the container hit its memory limit or is being CPU throttled, and **Host System Metrics** for disk or memory pressure on the node.
4. If a recent release caused it, roll back (`kubectl rollout undo` or the previous ECR tag over SSM), confirm the error rate returns to zero, then fix forward with a regression test.

## 2. Docker image

`app/Dockerfile` is a two-stage build on the pinned base `node:22.14.0-alpine3.21`:

| Stage | What it does |
| :--- | :--- |
| `deps` | `npm ci --omit=dev --ignore-scripts` — no ESLint, Vitest or Supertest in the image |
| `runtime` | Adds only `node_modules`, `package.json` and `src/`, creates UID/GID `10001`, sets `USER 10001:10001` |

It also carries OCI labels, `EXPOSE 8080`, and a `HEALTHCHECK` that calls `/health` with the Node runtime (no shell or curl needed). `app/.dockerignore` keeps tests, coverage, the lockfile-independent dev files and local env files out of the build context.

Build and read the size:

```bash
docker build -t devops-assessment-app:1.0.0 ./app
docker images devops-assessment-app:1.0.0 --format '{{.Size}}'
```

**Image size.** Docker was not available on the machine where this repository was prepared, so the image was not built there. The numbers below were measured without Docker: the base layers come from the Docker Hub manifest and their tar headers, the application sizes from `npm ci --omit=dev` and the source tree.

| Part | Size |
| :--- | :--- |
| `node:22.14.0-alpine3.21`, 4 layers, uncompressed | 150.5 MiB |
| The same layers as stored compressed in a registry | 52.7 MiB |
| `node_modules` from `npm ci --omit=dev` | 11 MiB |
| `package.json` and `src/` | 0.02 MiB |
| **Expected size reported by `docker images`** | **about 162 MB** |

Replace the last row with the real figure from the command above once the image is built.

## 3. Tests and linting

```bash
cd app
npm ci
npm run lint          # ESLint, no console, no unused vars, eqeqeq
npm run test:coverage # Vitest + v8 coverage
```

Coverage from the last local run: 8 tests, 98.86% statements, 91.42% branch. `src/index.js` is excluded from coverage because it only wires the modules together.

## 4. Host health script

```bash
./scripts/system_health.sh                        # text output, appends to health_log.txt
./scripts/system_health.sh --json                  # JSON on stdout
./scripts/system_health.sh --cpu 75 --mem 80 --disk 85
./scripts/system_health.sh --help
shellcheck -S warning scripts/system_health.sh
```

It collects CPU, memory, every mounted filesystem, load average and the top 5 processes by memory. The log file rotates at 1 MiB with three rotations. Exit codes: `0` healthy, `1` warning, `2` critical, so a monitoring agent can act on it.

Schedule it every five minutes, either way:

```bash
# cron
sudo mkdir -p /opt/devops-assessment/scripts
sudo cp scripts/system_health.sh /opt/devops-assessment/scripts/
sudo cp scripts/cron/system-health.cron /etc/cron.d/devops-system-health

# or systemd
sudo cp scripts/systemd/system-health.service /etc/systemd/system/
sudo cp scripts/systemd/system-health.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now system-health.timer
```

## 5. AWS infrastructure with Terraform

Create the state bucket and lock table once:

```bash
aws s3api create-bucket --bucket <YOUR_TF_STATE_BUCKET> --region us-east-1
aws s3api put-bucket-versioning --bucket <YOUR_TF_STATE_BUCKET> --versioning-configuration Status=Enabled
aws dynamodb create-table \
  --table-name devops-assessment-tf-locks \
  --attribute-definitions AttributeName=LockID,AttributeType=S \
  --key-schema AttributeName=LockID,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST --region us-east-1
```

Then:

```bash
cd terraform
terraform init \
  -backend-config="bucket=<YOUR_TF_STATE_BUCKET>" \
  -backend-config="key=devops-assessment/staging/terraform.tfstate" \
  -backend-config="region=us-east-1" \
  -backend-config="dynamodb_table=devops-assessment-tf-locks"

terraform plan  -var-file="environments/staging.tfvars"
terraform apply -var-file="environments/staging.tfvars"
terraform destroy -var-file="environments/staging.tfvars"   # clean up after testing
```

For production, run `terraform init -reconfigure` with `key=devops-assessment/production/terraform.tfstate`, then use `environments/production.tfvars`. The two environments differ only in that file, so the same code provisions both. Set `-var="github_repository=owner/repo"` once to create the GitHub OIDC role.

What it creates: a `t2.micro` instance in the default VPC, a security group with only the app port open (management goes over SSM, never SSH), an IAM instance profile limited to pulling that one ECR repository and writing that one log group, an ECR repository with immutable tags and scan on push, and a CloudWatch log group with a set retention period. IMDSv2 is required and the root volume is encrypted.

Outputs used by CI: `instance_id`, `ecr_repository_url`, `cloudwatch_log_group_name`, `github_actions_role_arn`.

## 6. Kubernetes (local cluster)

```bash
# 1. Cluster with the ingress port mapped (k8s/kind-config.yaml maps node :80 to host :8080)
kind create cluster --config k8s/kind-config.yaml

# 2. Ingress controller and metrics API (the HPA needs metrics-server)
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/kind/deploy.yaml
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
kubectl -n kube-system patch deployment metrics-server --type=json \
  -p='[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'
kubectl wait --namespace ingress-nginx --for=condition=ready pod --selector=app.kubernetes.io/component=controller --timeout=120s

# 3. Image, secret, manifests
docker build -t devops-assessment-app:1.0.0 ./app
kind load docker-image devops-assessment-app:1.0.0 --name devops
kubectl create secret generic devops-app-secrets --from-literal=SESSION_SIGNING_KEY="$(openssl rand -hex 32)"
kubectl apply -k k8s/
kubectl rollout status deployment/devops-app

# 4. Reach the service (add 127.0.0.1 devops-app.local to /etc/hosts first)
curl -s http://devops-app.local:8080/health

# or without the ingress controller
kubectl port-forward svc/devops-app 8080:80
curl -s http://localhost:8080/health
```

The Deployment runs 2 replicas with `maxSurge: 1` / `maxUnavailable: 0`, liveness and readiness probes on `/health`, CPU and memory requests and limits, `readOnlyRootFilesystem: true`, all capabilities dropped, and `runAsNonRoot` with UID 10001. A `PodDisruptionBudget` keeps one Pod up during node drains, and a `NetworkPolicy` allows ingress only from the ingress controller and monitoring namespace, with DNS as the only egress.

> **Note on the NetworkPolicy:** kind's default CNI does not enforce NetworkPolicy. The manifest is correct but only takes effect on a CNI that does, such as Calico or Cilium, or on EKS with the VPC CNI network policy feature enabled.

**Rolling update and rollback (zero downtime):**

```bash
docker build --build-arg APP_VERSION=1.1.0 -t devops-assessment-app:1.1.0 ./app
kind load docker-image devops-assessment-app:1.1.0 --name devops
kubectl set image deployment/devops-app devops-app=devops-assessment-app:1.1.0
kubectl set env deployment/devops-app APP_VERSION=1.1.0
kubectl rollout status deployment/devops-app
kubectl rollout history deployment/devops-app

kubectl rollout undo deployment/devops-app
kubectl rollout status deployment/devops-app
```

Paste the terminal output of those commands below when you run them:

```text
(rollout status / history / undo output)
```

**What would change on EKS:** an ingress controller behind an AWS load balancer with ACM certificates, External Secrets Operator pulling from Secrets Manager instead of a hand-made Secret, EKS Pod Identity instead of instance profiles, Karpenter or the cluster autoscaler instead of fixed node groups, and NetworkPolicies enforced by the VPC CNI.

## 7. CI/CD

`.github/workflows/pr.yml`, on every pull request:

| Job | What it checks |
| :--- | :--- |
| `lint-and-test` | ESLint, Vitest with coverage, coverage artifact upload |
| `lint-infra-and-scripts` | Hadolint on `app/Dockerfile`, ShellCheck on `scripts/system_health.sh` |
| `terraform-checks` | `terraform fmt -check -recursive`, then `terraform init -backend=false` and `terraform validate` |
| `lint-manifests` | actionlint on the workflows, kubeconform on `k8s/` |
| `docker-build-and-scan` | Build the image, Trivy scan, fail on `CRITICAL` |

`.github/workflows/main.yml`, on push to `main`: verify, then build and push `linux/amd64` and `linux/arm64` with Buildx and GitHub Actions layer caching, tagged `v<version>-<sha7>` and `v<version>`. Then deploy over AWS SSM, poll `/health` for up to 60 seconds, and roll back to the previous image if the smoke test fails.

Configure these in **Settings → Secrets and variables → Actions**. No credential is in the repository. Until `AWS_REGION` exists as a repository variable, the build and deploy jobs skip, so the workflow stays green on a fresh clone.

| Type | Name | Source |
| :--- | :--- | :--- |
| Secret | `AWS_ROLE_ARN` | `terraform output github_actions_role_arn` |
| Secret | `EC2_INSTANCE_ID` | `terraform output instance_id` |
| Variable | `AWS_REGION` | e.g. `us-east-1` |
| Variable | `ECR_REPOSITORY` | e.g. `devops-assessment-production-app` |
| Variable | `CLOUDWATCH_LOG_GROUP` | e.g. `/aws/ec2/devops-assessment-production` |
| Variable | `DEPLOY_ENVIRONMENT` | `staging` or `production` |

## 8. Architecture

```mermaid
flowchart LR
    Dev[Push or Pull Request] --> PR{PR checks}
    PR -->|ESLint, Vitest, coverage| G1[Code gate]
    PR -->|Hadolint, ShellCheck, Terraform, actionlint, kubeconform| G2[Infra gate]
    PR -->|Build + Trivy CRITICAL| G3[Image gate]
    Dev -->|Merge to main| CD[Main workflow]
    CD --> OIDC[GitHub OIDC to AWS]
    OIDC --> BX[Buildx amd64 + arm64, cached]
    BX -->|v1.0.0-abc1234, v1.0.0| ECR[(ECR)]
    ECR --> SSM[SSM RunShellScript]
    SSM --> Run[Pull and start container]
    Run --> Smoke{/health}
    Smoke -->|200| OK[Done]
    Smoke -->|fail| RB[Roll back to previous tag]
```

```mermaid
flowchart TB
    C[Client] --> I[Ingress devops-app.local:8080]
    I --> S[Service :80 to :8080]
    S --> P1[Pod 1, uid 10001, read-only root]
    S --> P2[Pod 2, uid 10001, read-only root]
    CM[ConfigMap] -.-> P1 & P2
    SEC[Secret, created out of band] -.-> P1 & P2
    HPA[HPA 2-6 pods at 70% CPU] --> P1 & P2
    PDB[PDB minAvailable 1] -.-> P1 & P2
```

```mermaid
flowchart LR
    App[devops-app :8080] -->|/metrics| Prom[Prometheus, 15d retention]
    Node[Node Exporter] --> Prom
    cAdv[cAdvisor] --> Prom
    App -->|stdout JSON| Sock[docker.sock]
    Sock --> Alloy[Alloy]
    Alloy -->|level, path labels| Loki[Loki, 168h retention]
    Prom --> Graf[Grafana :3000]
    Loki --> Graf
```

## 9. Design decisions

- **Alpine instead of distroless.** A pinned `node:22.14.0-alpine3.21` keeps `HEALTHCHECK` and in-container debugging simple for roughly 15 MB more than distroless. With a regulatory requirement I would switch to distroless and move the healthcheck into the orchestrator, where Kubernetes and ECS do it anyway.
- **EC2 instead of ECS or EKS.** One service on the Free Tier is cheapest and easiest to explain. ECS Fargate removes host patching; EKS is only worth it for several teams or services that need service mesh and shared ingress. The Kubernetes step exists to show that path separately.
- **Tagging.** Every push gets `v<version>-<sha7>` and `v<version>`, never `latest` alone. ECR tags are immutable, so a tag cannot be overwritten.
- **Secrets.** Nothing in Git. CI uses GitHub OIDC to assume a short-lived role; EC2 pulls from ECR through its instance profile; the Kubernetes Secret is created out of band and only `k8s/secret.example.yaml` is committed.
- **Loki labels.** Alloy parses the Pino JSON and promotes only `level` and a normalized `path` (`/`, `/health`, `/metrics`, `/unmatched`). Request paths, timestamps and latencies stay in the log body and are queried with `| json`. Arbitrary request paths as labels would blow up the index.
- **Alert thresholds.** `AppInstanceDown` at `up == 0` for 1 minute tolerates one missed scrape. Error rate above 5% for 2 minutes ignores single 4xx blips. Disk above 80% for 5 minutes leaves time to prune images. Container memory above 85% of the limit for 3 minutes catches leaks before the OOM killer. p95 above 500 ms for 3 minutes catches event-loop stalls.
- **Host access for the exporters.** Node Exporter runs with `pid: host` and read-only `/proc`, `/sys` and `/` mounts; cAdvisor needs `privileged` and the cgroup paths; Alloy reads the Docker socket read-only. All three stay on the internal network with no published port.
- **Alerts are pulled, not pushed.** The rules live in Prometheus and are visible in Grafana; Alertmanager routing is listed as a follow-up.

## 10. Deployment and rollback

A change reaches production in this order: PR checks pass, the change merges to `main`, the main workflow builds and scans a multi-arch image and pushes two immutable tags, then SSM pulls that exact tag on the EC2 host, stops the old container and starts the new one. The workflow polls `/health` twelve times over 60 seconds. If the new container does not answer, it starts the previous image again and fails the run, so a bad release never stays live.

On Kubernetes the same idea is handled by the rollout itself: `maxUnavailable: 0` keeps both old Pods serving until new Pods pass the readiness probe, and `kubectl rollout undo` returns to the previous revision. The PDB keeps one Pod up if a node is drained at the same time.

## 11. Security

- No long-lived AWS keys: OIDC for CI, instance profile for EC2.
- Security group exposes only the app port; SSH is closed, administration is over SSM. IMDSv2 required, EBS encrypted.
- Container runs as UID 10001 with a read-only root filesystem, all capabilities dropped and `no-new-privileges`; `x-powered-by` is disabled.
- `npm ci --omit=dev --ignore-scripts` blocks install-time scripts from running in the build.
- Hadolint, ShellCheck, Terraform fmt/validate, actionlint, kubeconform and Trivy (`CRITICAL`) run before merge.
- Only Grafana has a host port; Prometheus, Loki, Alloy and both exporters are internal.

## 12. Rough monthly AWS cost (us-east-1)

| Resource | Configuration | First 12 months | After Free Tier |
| :--- | :--- | :--- | :--- |
| EC2 `t2.micro` | 730 h/month | $0.00 | about $8.47 |
| EBS `gp3` | 16 GB, encrypted | $0.00 | about $1.28 |
| ECR | about 200 MB, lifecycle keeps 10 images | $0.00 | about $0.02 |
| CloudWatch Logs | about 1 GB, 14–30 day retention | $0.00 | about $0.53 |
| S3 + DynamoDB | Terraform state and lock | about $0.00 | about $0.05 |
| Data transfer out | about 5 GB | $0.00 | about $0.45 |
| **Total** | | **about $0.00** | **about $10.80** |

## 13. What was verified here, and what was not

Run on the machine where this repository was prepared (Windows, Node 24; the app targets Node 22):

- `npm run lint` and `npm run test:coverage` in `app/`: clean, 8 tests, 98.86% statements.
- The service started from the production file set and answered `/`, `/health` and `/metrics`. Real output:

```text
$ curl -s http://127.0.0.1:18099/
{"message":"Hello from DevOps Task!","status":"running","version":"1.0.0"}

$ curl -s http://127.0.0.1:18099/health
{"status":"healthy","version":"1.0.0","environment":"development","uptime_seconds":2}

$ curl -s http://127.0.0.1:18099/metrics
http_requests_total{method="GET",path="/",status_code="200"} 1
http_requests_total{method="GET",path="/health",status_code="200"} 1
http_requests_total{method="GET",path="/unmatched",status_code="404"} 1
http_errors_total{method="GET",path="/unmatched",status_code="404"} 1
http_request_duration_seconds_bucket{le="0.01",method="GET",path="/",status_code="200"} 1

$ stdout, one JSON object per line
{"level":"info","timestamp":"2026-12-10T20:08:47.116Z","environment":"development","version":"1.0.0","port":18099,"message":"server listening"}
{"level":"warn","timestamp":"2026-12-10T20:08:48.985Z","environment":"development","version":"1.0.0","method":"GET","path":"/unmatched","request_path":"/nope","status_code":404,"latency_ms":0.493,"message":"request returned client error"}
```

- `bash -n scripts/system_health.sh` clean, script ran and returned exit code `1` with a `[WARNING]` line when a disk was above the default threshold. ShellCheck is enforced in CI; it is not installed on this machine.
- hadolint 2.12.0 on `app/Dockerfile`: no findings.
- Terraform 1.9.8: `fmt -check -recursive` clean, `init -backend=false` and `validate` report the configuration as valid.
- kubeconform 0.6.7 with Kubernetes 1.30 schemas: 8 manifests valid.
- actionlint 1.7.7 on both workflows: no findings.
- `promtool check rules monitoring/prometheus/alerts.yml`: `SUCCESS: 5 rules found`.
- Prometheus 3.2.1 started with that scrape config and alert file: target `devops-app` reported `up = 1`, `http_requests_total` arrived with `method`, `path` and `status_code` labels, and the error-ratio expression returned a number instead of `NaN`.
- Grafana 11.5.2 started with the repository's provisioning directory: both data sources and all three dashboards were loaded from files, and the Application dashboard rendered live metrics and the Loki log panel (the screenshot in section 1).
- Base image layers measured from the Docker Hub manifest: 150.5 MiB uncompressed, which with the application files gives the expected image size in section 2.

Not run here, because Docker, an AWS account and a Kubernetes cluster were not available: `docker build` and the real image size, the full Compose stack (so no Host or Containers dashboard capture), `terraform apply`, and the `kubectl` rollout. The README marks where that output goes.

## 14. What I would improve with more time

- Alertmanager with Slack routing, so alerts leave the cluster instead of only showing in Grafana.
- SBOM generation with Syft and image signing with Cosign for the keyless OIDC flow.
- Add the system_health.sh warning to the same webhook as the alerts.
- A `kind`-based integration job that installs the manifests and curls `/health` in CI.
- `tfsec` or `checkov` on the Terraform, and a pre-commit hook that runs fmt, hadolint and shellcheck locally.

## 15. AI tools

AI assistance was used for boilerplate: Express middleware, Terraform resources, Grafana dashboard JSON, Kubernetes YAML and the first README draft. Every design choice (OIDC, immutable tags, read-only root filesystem, Loki labels, alert thresholds) and every result above was checked by running the tool or the command shown: ESLint, Vitest, hadolint, Terraform fmt/validate, kubeconform, actionlint, the health script, and the live service. Where a result could not be produced on the preparation machine, this README says so instead of reporting a number.
