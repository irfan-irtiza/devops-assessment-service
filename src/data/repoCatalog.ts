export type SectionId =
  | 'overview'
  | 'cicd'
  | 'terraform'
  | 'kubernetes'
  | 'observability'
  | 'automation';

export interface NavSection {
  id: SectionId;
  label: string;
  directory: string;
  summary: string;
}

export interface RepoFileEntry {
  path: string;
  category: Exclude<SectionId, 'overview'> | 'application' | 'root';
  purpose: string;
  keyDetail: string;
}

export interface EndpointContract {
  id: string;
  method: string;
  path: string;
  statusCode: number;
  description: string;
  responseContentType: string;
  responseBody: string;
  pinoLogSample: string;
}

export interface MonitoringComponent {
  service: string;
  image: string;
  networkAccess: string;
  retentionOrRole: string;
}

export interface AlertRuleSummary {
  name: string;
  threshold: string;
  forDuration: string;
  severity: 'Critical' | 'Warning';
  rationale: string;
}

export const NAV_SECTIONS: NavSection[] = [
  {
    id: 'overview',
    label: 'Overview & App',
    directory: 'app/',
    summary: 'Express microservice, Prometheus metrics, Pino JSON logs, unit tests, and multi-stage Alpine container.',
  },
  {
    id: 'cicd',
    label: 'CI/CD Pipelines',
    directory: '.github/workflows/',
    summary: 'PR quality/Trivy gates and main branch OIDC multi-arch ECR release with SSM deployment and rollback.',
  },
  {
    id: 'terraform',
    label: 'Terraform AWS',
    directory: 'terraform/',
    summary: 'Free Tier EC2, least-privilege IAM instance profile, CloudWatch Logs, ECR, and S3 locked remote state.',
  },
  {
    id: 'kubernetes',
    label: 'Kubernetes',
    directory: 'k8s/',
    summary: 'Zero-downtime RollingUpdate Deployment, non-root read-only pods, ClusterIP Service, Ingress, and CPU HPA.',
  },
  {
    id: 'observability',
    label: 'Observability Stack',
    directory: 'monitoring/',
    summary: 'Pinned Prometheus, Grafana, Loki, Alloy, Node Exporter, and cAdvisor with provisioned dashboards and alerts.',
  },
  {
    id: 'automation',
    label: 'Linux Automation',
    directory: 'scripts/',
    summary: 'POSIX/Bash host health check with thresholds, JSON output, log rotation, cron, and systemd timer.',
  },
];

export const REPO_FILES: RepoFileEntry[] = [
  {
    path: 'app/src/app.js',
    category: 'application',
    purpose: 'Express app factory with /, /health, /metrics, normalized paths, and Pino request logging',
    keyDetail: 'Disables x-powered-by; returns 503 on /health while draining',
  },
  {
    path: 'app/src/index.js',
    category: 'application',
    purpose: 'HTTP server entrypoint and SIGTERM/SIGINT graceful connection draining',
    keyDetail: 'Closes idle connections with 10s safety exit timeout',
  },
  {
    path: 'app/src/metrics.js',
    category: 'application',
    purpose: 'Isolated prom-client registry and HTTP metrics definitions',
    keyDetail: 'http_requests_total, http_errors_total, http_request_duration_seconds',
  },
  {
    path: 'app/src/logger.js',
    category: 'application',
    purpose: 'Structured JSON logger emitting ISO timestamps and string severity levels to stdout',
    keyDetail: 'Fields: timestamp, level, method, path, status_code, latency_ms',
  },
  {
    path: 'app/src/config.js',
    category: 'application',
    purpose: 'Validates PORT, LOG_LEVEL, ENVIRONMENT, and APP_VERSION from environment variables',
    keyDetail: 'Fails fast on out-of-range TCP ports',
  },
  {
    path: 'app/tests/app.test.js',
    category: 'application',
    purpose: 'Vitest + Supertest suite covering endpoints, 404/500 paths, config, logs, and shutdown',
    keyDetail: '8/8 tests passing · 98.86% statement coverage',
  },
  {
    path: 'app/Dockerfile',
    category: 'application',
    purpose: 'Multi-stage pinned node:22.14.0-alpine3.21 image running as UID 10001',
    keyDetail: 'Includes OCI labels, npm ci --omit=dev, and exec HEALTHCHECK',
  },
  {
    path: 'docker-compose.yml',
    category: 'root',
    purpose: 'Runs app on port 8080 with resource limits, read-only rootfs, and healthcheck',
    keyDetail: '0.50 CPU / 256M RAM limits on observability_net',
  },
  {
    path: 'docker-compose.monitoring.yml',
    category: 'observability',
    purpose: 'Launches Prometheus, Grafana, Loki, Alloy, Node Exporter, and cAdvisor',
    keyDetail: 'Only Grafana (:3000) exposed to host; credentials via .env',
  },
  {
    path: '.github/workflows/pr.yml',
    category: 'cicd',
    purpose: 'PR validation: ESLint, Vitest coverage, Hadolint, ShellCheck, Docker build, Trivy scan',
    keyDetail: 'Fails build on CRITICAL OS or library vulnerabilities',
  },
  {
    path: '.github/workflows/main.yml',
    category: 'cicd',
    purpose: 'Main deployment: OIDC auth, multi-arch ECR push, SSM deploy, /health smoke test, rollback',
    keyDetail: 'Tags v<semver>-<sha> and v<semver>; restores prior image on failure',
  },
  {
    path: 'terraform/main.tf',
    category: 'terraform',
    purpose: 'Default VPC EC2 (t2.micro), SG (:8080 only), immutable ECR, CloudWatch Log Group, IAM profile',
    keyDetail: 'IMDSv2 required, encrypted gp3 root volume, no public SSH',
  },
  {
    path: 'terraform/oidc.tf',
    category: 'terraform',
    purpose: 'Optional GitHub Actions OIDC identity provider and least-privilege ECR/SSM role',
    keyDetail: 'Enabled when var.github_repository is provided',
  },
  {
    path: 'terraform/backend.tf',
    category: 'terraform',
    purpose: 'Encrypted S3 remote state backend with DynamoDB/native lock configuration',
    keyDetail: 'Environment state keys passed via -backend-config',
  },
  {
    path: 'terraform/environments/staging.tfvars',
    category: 'terraform',
    purpose: 'Staging parameter overrides (t2.micro, 14-day CloudWatch retention)',
    keyDetail: 'environment = "staging"',
  },
  {
    path: 'terraform/environments/production.tfvars',
    category: 'terraform',
    purpose: 'Production parameter overrides (t2.micro, 30-day CloudWatch retention)',
    keyDetail: 'environment = "production"',
  },
  {
    path: 'k8s/deployment.yaml',
    category: 'kubernetes',
    purpose: '2-replica Deployment with RollingUpdate, probes, limits, and read-only UID 10001 pods',
    keyDetail: 'maxSurge: 1, maxUnavailable: 0, emptyDir /tmp mount',
  },
  {
    path: 'k8s/hpa.yaml',
    category: 'kubernetes',
    purpose: 'HorizontalPodAutoscaler scaling 2 to 6 replicas at 70% average CPU utilization',
    keyDetail: 'autoscaling/v2 targeting Deployment/devops-app',
  },
  {
    path: 'k8s/service.yaml',
    category: 'kubernetes',
    purpose: 'ClusterIP Service mapping port 80 to container port 8080',
    keyDetail: 'Backed by selector app=devops-app',
  },
  {
    path: 'k8s/ingress.yaml',
    category: 'kubernetes',
    purpose: 'NGINX Ingress routing devops-app.local to devops-app Service',
    keyDetail: 'Port-forward fallback documented in README',
  },
  {
    path: 'k8s/secret.example.yaml',
    category: 'kubernetes',
    purpose: 'Non-secret template demonstrating out-of-band Secret creation',
    keyDetail: 'Plaintext secrets excluded in .gitignore',
  },
  {
    path: 'monitoring/prometheus/alerts.yml',
    category: 'observability',
    purpose: '5 Prometheus alerting rules covering availability, 5xx/4xx ratio, disk, memory, p95 latency',
    keyDetail: 'Explained thresholds and for durations',
  },
  {
    path: 'monitoring/alloy/config.alloy',
    category: 'observability',
    purpose: 'Docker socket log discovery and Pino JSON parsing into Loki',
    keyDetail: 'Promotes only low-cardinality level and path labels',
  },
  {
    path: 'monitoring/loki/loki-config.yaml',
    category: 'observability',
    purpose: 'Loki 3.x TSDB storage with compactor and 168-hour retention',
    keyDetail: '7-day automatic log compaction',
  },
  {
    path: 'monitoring/grafana/dashboards/application-dashboard.json',
    category: 'observability',
    purpose: 'Grafana Application dashboard combining request/error/latency metrics with Loki logs',
    keyDetail: 'Includes level and path template filters',
  },
  {
    path: 'monitoring/grafana/dashboards/host-dashboard.json',
    category: 'observability',
    purpose: 'Node Exporter Host dashboard for CPU, memory, disk, and network traffic',
    keyDetail: 'Excludes virtual filesystems from disk alerts',
  },
  {
    path: 'monitoring/grafana/dashboards/containers-dashboard.json',
    category: 'observability',
    purpose: 'cAdvisor Containers dashboard tracking CPU, memory, and memory % of limits',
    keyDetail: 'Highlights containers approaching OOM limits',
  },
  {
    path: 'scripts/system_health.sh',
    category: 'automation',
    purpose: 'Host health script with --cpu, --mem, --disk flags, --json output, and log rotation',
    keyDetail: 'Exit codes: 0 healthy, 1 warning, 2 critical',
  },
  {
    path: 'scripts/systemd/system-health.timer',
    category: 'automation',
    purpose: 'systemd timer triggering system_health.sh every 5 minutes (plus cron alternative)',
    keyDetail: 'Paired with hardened oneshot service unit',
  },
];

export const ENDPOINT_CONTRACTS: EndpointContract[] = [
  {
    id: 'root',
    method: 'GET',
    path: '/',
    statusCode: 200,
    description: 'Service welcome payload reading APP_VERSION from environment configuration.',
    responseContentType: 'application/json',
    responseBody: JSON.stringify(
      {
        message: 'Hello from DevOps Task!',
        status: 'running',
        version: '1.0.0',
      },
      null,
      2,
    ),
    pinoLogSample: JSON.stringify(
      {
        level: 'info',
        timestamp: '2026-12-10T18:45:00.120Z',
        environment: 'production',
        version: '1.0.0',
        method: 'GET',
        path: '/',
        request_path: '/',
        status_code: 200,
        latency_ms: 0.842,
        message: 'request completed',
      },
      null,
      2,
    ),
  },
  {
    id: 'health',
    method: 'GET',
    path: '/health',
    statusCode: 200,
    description: 'Liveness and readiness probe endpoint; switches to HTTP 503 during SIGTERM drain.',
    responseContentType: 'application/json',
    responseBody: JSON.stringify(
      {
        status: 'healthy',
        version: '1.0.0',
        environment: 'production',
        uptime_seconds: 142,
      },
      null,
      2,
    ),
    pinoLogSample: JSON.stringify(
      {
        level: 'info',
        timestamp: '2026-12-10T18:45:05.011Z',
        environment: 'production',
        version: '1.0.0',
        method: 'GET',
        path: '/health',
        request_path: '/health',
        status_code: 200,
        latency_ms: 0.314,
        message: 'request completed',
      },
      null,
      2,
    ),
  },
  {
    id: 'metrics',
    method: 'GET',
    path: '/metrics',
    statusCode: 200,
    description: 'Prometheus exposition endpoint with request count, error count, and latency histogram.',
    responseContentType: 'text/plain; version=0.0.4',
    responseBody: [
      '# HELP http_requests_total Total number of HTTP requests received',
      '# TYPE http_requests_total counter',
      'http_requests_total{method="GET",path="/",status_code="200"} 12',
      '',
      '# HELP http_errors_total Total number of HTTP error responses (status >= 400)',
      '# TYPE http_errors_total counter',
      'http_errors_total{method="GET",path="/unmatched",status_code="404"} 1',
      '',
      '# HELP http_request_duration_seconds HTTP request latency in seconds',
      '# TYPE http_request_duration_seconds histogram',
      'http_request_duration_seconds_bucket{le="0.005",method="GET",path="/",status_code="200"} 12',
    ].join('\n'),
    pinoLogSample: JSON.stringify(
      {
        level: 'info',
        timestamp: '2026-12-10T18:45:10.402Z',
        environment: 'production',
        version: '1.0.0',
        method: 'GET',
        path: '/metrics',
        request_path: '/metrics',
        status_code: 200,
        latency_ms: 1.945,
        message: 'request completed',
      },
      null,
      2,
    ),
  },
  {
    id: 'not-found',
    method: 'GET',
    path: '/unknown',
    statusCode: 404,
    description: 'Normalized to path="/unmatched" in metrics & Loki labels to prevent cardinality spikes.',
    responseContentType: 'application/json',
    responseBody: JSON.stringify(
      {
        error: 'Not Found',
        path: '/unknown',
      },
      null,
      2,
    ),
    pinoLogSample: JSON.stringify(
      {
        level: 'warn',
        timestamp: '2026-12-10T18:45:12.880Z',
        environment: 'production',
        version: '1.0.0',
        method: 'GET',
        path: '/unmatched',
        request_path: '/unknown',
        status_code: 404,
        latency_ms: 0.412,
        message: 'request returned client error',
      },
      null,
      2,
    ),
  },
];

export const MONITORING_COMPONENTS: MonitoringComponent[] = [
  {
    service: 'Prometheus',
    image: 'prom/prometheus:v3.2.1',
    networkAccess: 'Internal only (monitoring_internal + observability_net)',
    retentionOrRole: '15d / 2GB retention; scrapes app, Node Exporter, and cAdvisor',
  },
  {
    service: 'Grafana',
    image: 'grafana/grafana:11.5.2',
    networkAccess: 'Host port 3000:3000 (credentials via .env)',
    retentionOrRole: 'Provisioned Prometheus & Loki datasources + 3 JSON dashboards',
  },
  {
    service: 'Loki',
    image: 'grafana/loki:3.4.2',
    networkAccess: 'Internal only (monitoring_internal)',
    retentionOrRole: '168h (7d) TSDB v13 retention with filesystem compactor',
  },
  {
    service: 'Grafana Alloy',
    image: 'grafana/alloy:v1.7.5',
    networkAccess: 'Internal only + :ro Docker socket',
    retentionOrRole: 'Discovers Docker logs; promotes only level & path Loki labels',
  },
  {
    service: 'Node Exporter',
    image: 'prom/node-exporter:v1.9.0',
    networkAccess: 'Internal only + pid:host + :ro /proc,/sys,/',
    retentionOrRole: 'Exports host CPU, memory, filesystem, and NIC metrics',
  },
  {
    service: 'cAdvisor',
    image: 'gcr.io/cadvisor/cadvisor:v0.52.1',
    networkAccess: 'Internal only + privileged + :ro cgroup mounts',
    retentionOrRole: 'Exports per-container CPU, working-set RAM, and memory limits',
  },
];

export const ALERT_RULES: AlertRuleSummary[] = [
  {
    name: 'AppInstanceDown',
    threshold: 'up{job="devops-app"} == 0',
    forDuration: '1m',
    severity: 'Critical',
    rationale: 'Four consecutive failed 15s scrapes confirm true downtime rather than a container restart.',
  },
  {
    name: 'HighHttpErrorRate',
    threshold: 'http_errors_total / http_requests_total > 5%',
    forDuration: '2m',
    severity: 'Critical',
    rationale: 'Filters transient single-request anomalies while catching sustained regressions quickly.',
  },
  {
    name: 'HostDiskUsageHigh',
    threshold: 'Filesystem used > 80%',
    forDuration: '5m',
    severity: 'Warning',
    rationale: 'Leaves runway to prune old Docker layers or logs before reaching 100% disk lockup.',
  },
  {
    name: 'ContainerMemoryNearLimit',
    threshold: 'working_set / spec_limit > 85%',
    forDuration: '3m',
    severity: 'Warning',
    rationale: 'Detects memory pressure before the Linux OOM killer terminates the container.',
  },
  {
    name: 'HighRequestLatencyP95',
    threshold: 'p95 duration > 0.5s',
    forDuration: '3m',
    severity: 'Warning',
    rationale: 'Surfaces event-loop blocking or downstream slowdowns early.',
  },
];

export function filterRepoFiles(
  files: RepoFileEntry[],
  query: string,
  category: string,
): RepoFileEntry[] {
  const normalizedQuery = query.trim().toLowerCase();
  return files.filter((entry) => {
    const matchesCategory = category === 'all' || entry.category === category;
    if (!matchesCategory) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      entry.path.toLowerCase().includes(normalizedQuery) ||
      entry.purpose.toLowerCase().includes(normalizedQuery) ||
      entry.keyDetail.toLowerCase().includes(normalizedQuery)
    );
  });
}
