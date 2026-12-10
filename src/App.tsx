import { Check, Copy, Menu } from 'lucide-react';
import { useState } from 'react';
import { CommandSnippet } from './components/CommandSnippet';
import { EndpointInspector } from './components/EndpointInspector';
import { FileInventoryTable } from './components/FileInventoryTable';
import { SidebarNav } from './components/SidebarNav';
import {
  ALERT_RULES,
  MONITORING_COMPONENTS,
  NAV_SECTIONS,
  type SectionId,
} from './data/repoCatalog';

const QUICKSTART_COMMAND =
  'cp .env.example .env && docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d --build';

export default function App() {
  const [activeSection, setActiveSection] = useState<SectionId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copiedQuickstart, setCopiedQuickstart] = useState(false);

  const currentSectionMeta =
    NAV_SECTIONS.find((item) => item.id === activeSection) ?? NAV_SECTIONS[0];

  const handleCopyQuickstart = async () => {
    try {
      await navigator.clipboard.writeText(QUICKSTART_COMMAND);
      setCopiedQuickstart(true);
      window.setTimeout(() => setCopiedQuickstart(false), 1800);
    } catch {
      setCopiedQuickstart(false);
    }
  };

  const handleSelectSection = (section: SectionId) => {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <SidebarNav
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded lg:hidden focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap">
                DevOps Platform
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {currentSectionMeta.label}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyQuickstart}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-colors whitespace-nowrap shrink-0"
          >
            {copiedQuickstart ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Copied Quickstart</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                <span>Copy Quickstart</span>
              </>
            )}
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200">
            <div className="max-w-3xl">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {currentSectionMeta.label}
              </h1>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                {currentSectionMeta.summary}
              </p>
            </div>
            <div className="text-xs text-slate-500 font-mono whitespace-nowrap shrink-0">
              {currentSectionMeta.directory} · Node 22.14.0 · Alpine 3.21
            </div>
          </div>

          {activeSection === 'overview' && (
            <>
              <section
                aria-label="Verified repository baseline"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
              >
                <div className="p-4">
                  <div className="text-xs font-medium text-slate-500">App Unit Tests</div>
                  <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
                    8 / 8 Passed
                  </div>
                  <div className="text-xs text-slate-600 mt-1 tabular-nums">
                    98.86% statement coverage
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-xs font-medium text-slate-500">Container User</div>
                  <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums font-mono">
                    UID 10001
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Non-root · Read-only rootfs
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-xs font-medium text-slate-500">Observability Stack</div>
                  <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
                    6 Services
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Only Grafana :3000 exposed
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-xs font-medium text-slate-500">Alerting Rules</div>
                  <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums">
                    5 Active Rules
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Down, 5xx, Disk, RAM, p95
                  </div>
                </div>
              </section>

              <EndpointInspector />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <CommandSnippet
                  title="Run App + Full Observability Stack"
                  command={QUICKSTART_COMMAND}
                />
                <CommandSnippet
                  title="Run ESLint & Vitest Coverage Suite"
                  command="npm --prefix app ci && npm --prefix app run lint && npm --prefix app run test:coverage"
                />
              </div>

              <FileInventoryTable />
            </>
          )}

          {activeSection === 'cicd' && (
            <div className="space-y-6">
              <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900">
                    Workflow Gates &amp; Release Pipeline
                  </h2>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Automated PR verification and zero-static-key AWS OIDC deployments.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th scope="col" className="px-5 py-2.5">Workflow</th>
                        <th scope="col" className="px-5 py-2.5">Trigger</th>
                        <th scope="col" className="px-5 py-2.5">Pipeline Stages</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      <tr>
                        <td className="px-5 py-3 font-mono text-xs text-slate-900 whitespace-nowrap">
                          .github/workflows/pr.yml
                        </td>
                        <td className="px-5 py-3 text-slate-700 whitespace-nowrap">
                          pull_request (main)
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          ESLint, Vitest + coverage artifact, Hadolint, ShellCheck, Buildx image build, Trivy scan failing on CRITICAL CVEs.
                        </td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 font-mono text-xs text-slate-900 whitespace-nowrap">
                          .github/workflows/main.yml
                        </td>
                        <td className="px-5 py-3 text-slate-700 whitespace-nowrap">
                          push (main)
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          GitHub OIDC AWS auth, multi-arch (amd64/arm64) ECR push tagged with semver + SHA, AWS SSM deploy, /health smoke test, automatic rollback on failure.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900">
                    Required GitHub Actions Secrets &amp; Variables
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th scope="col" className="px-5 py-2.5">Type</th>
                        <th scope="col" className="px-5 py-2.5">Identifier</th>
                        <th scope="col" className="px-5 py-2.5">Purpose</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      <tr>
                        <td className="px-5 py-3 text-xs font-medium text-slate-700">Secret</td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-900">AWS_ROLE_ARN</td>
                        <td className="px-5 py-3 text-slate-600">IAM role ARN assumed via GitHub OIDC web identity token.</td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 text-xs font-medium text-slate-700">Secret</td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-900">EC2_INSTANCE_ID</td>
                        <td className="px-5 py-3 text-slate-600">Target EC2 instance ID managed via AWS Systems Manager.</td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 text-xs font-medium text-slate-700">Variable</td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-900">AWS_REGION</td>
                        <td className="px-5 py-3 text-slate-600">Target AWS region (e.g. us-east-1).</td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 text-xs font-medium text-slate-700">Variable</td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-900">ECR_REPOSITORY</td>
                        <td className="px-5 py-3 text-slate-600">Immutable Amazon ECR repository name.</td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 text-xs font-medium text-slate-700">Variable</td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-900">CLOUDWATCH_LOG_GROUP</td>
                        <td className="px-5 py-3 text-slate-600">CloudWatch Log Group for awslogs container driver.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {activeSection === 'terraform' && (
            <div className="space-y-6">
              <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900">
                    AWS Free Tier Infrastructure Resources
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th scope="col" className="px-5 py-2.5">Resource</th>
                        <th scope="col" className="px-5 py-2.5">File</th>
                        <th scope="col" className="px-5 py-2.5">Security &amp; Cost Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      <tr>
                        <td className="px-5 py-3 font-medium text-slate-900">EC2 Instance (t2.micro)</td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-700">terraform/main.tf</td>
                        <td className="px-5 py-3 text-slate-600">IMDSv2 required, encrypted 16GB gp3 EBS, Docker + awslogs user_data bootstrap.</td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 font-medium text-slate-900">Security Group</td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-700">terraform/main.tf</td>
                        <td className="px-5 py-3 text-slate-600">Exposes only TCP 8080; zero public SSH port 22 (SSM Session Manager used instead).</td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 font-medium text-slate-900">IAM Instance Profile</td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-700">terraform/main.tf</td>
                        <td className="px-5 py-3 text-slate-600">Scoped to specific ECR repo ARN, CloudWatch Log Group ARN, and AmazonSSMManagedInstanceCore.</td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 font-medium text-slate-900">S3 Remote State</td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-700">terraform/backend.tf</td>
                        <td className="px-5 py-3 text-slate-600">Server-side encryption enabled with DynamoDB / native S3 state locking.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <CommandSnippet
                  title="Initialize & Plan Staging"
                  command={'cd terraform && terraform init -backend-config="bucket=<STATE_BUCKET>" -backend-config="key=devops-assessment/staging/terraform.tfstate" -backend-config="region=us-east-1" -backend-config="dynamodb_table=devops-assessment-tf-locks" && terraform plan -var-file="environments/staging.tfvars"'}
                />
                <CommandSnippet
                  title="Apply Production Environment"
                  command={'cd terraform && terraform apply -var-file="environments/production.tfvars"'}
                />
              </div>
            </div>
          )}

          {activeSection === 'kubernetes' && (
            <div className="space-y-6">
              <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900">
                    Kubernetes Workloads &amp; Security Controls
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th scope="col" className="px-5 py-2.5">Manifest</th>
                        <th scope="col" className="px-5 py-2.5">Kind</th>
                        <th scope="col" className="px-5 py-2.5">Key Settings</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      <tr>
                        <td className="px-5 py-3 font-mono text-xs text-slate-900">k8s/deployment.yaml</td>
                        <td className="px-5 py-3 text-slate-700">Deployment</td>
                        <td className="px-5 py-3 text-slate-600">2 replicas, maxUnavailable: 0, UID 10001, readOnlyRootFilesystem: true, /health probes, 100m/64Mi requests, 250m/128Mi limits.</td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 font-mono text-xs text-slate-900">k8s/hpa.yaml</td>
                        <td className="px-5 py-3 text-slate-700">HorizontalPodAutoscaler</td>
                        <td className="px-5 py-3 text-slate-600">Scales 2 to 6 replicas targeting 70% CPU utilization.</td>
                      </tr>
                      <tr>
                        <td className="px-5 py-3 font-mono text-xs text-slate-900">k8s/service.yaml &amp; ingress.yaml</td>
                        <td className="px-5 py-3 text-slate-700">Service / Ingress</td>
                        <td className="px-5 py-3 text-slate-600">ClusterIP :80 -&gt; :8080 with NGINX Ingress (devops-app.local) and port-forward fallback.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <CommandSnippet
                  title="Deploy to kind / minikube / k3d"
                  command={'kubectl create secret generic devops-app-secrets --from-literal=SESSION_SIGNING_KEY="$(openssl rand -hex 32)" && kubectl apply -k k8s/ && kubectl port-forward svc/devops-app 8080:80'}
                />
                <CommandSnippet
                  title="Zero-Downtime Update & Rollback"
                  command={'kubectl set image deployment/devops-app devops-app=devops-assessment-app:1.1.0 && kubectl rollout status deployment/devops-app && kubectl rollout undo deployment/devops-app'}
                />
              </div>
            </div>
          )}

          {activeSection === 'observability' && (
            <div className="space-y-6">
              <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900">
                    Pinned 6-Component Observability Stack
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th scope="col" className="px-5 py-2.5">Component</th>
                        <th scope="col" className="px-5 py-2.5">Pinned Image</th>
                        <th scope="col" className="px-5 py-2.5">Network &amp; Mounts</th>
                        <th scope="col" className="px-5 py-2.5">Role &amp; Retention</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {MONITORING_COMPONENTS.map((comp) => (
                        <tr key={comp.service}>
                          <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">
                            {comp.service}
                          </td>
                          <td className="px-5 py-3 font-mono text-xs text-slate-800 whitespace-nowrap">
                            {comp.image}
                          </td>
                          <td className="px-5 py-3 text-xs text-slate-600">{comp.networkAccess}</td>
                          <td className="px-5 py-3 text-xs text-slate-600">{comp.retentionOrRole}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900">
                    Prometheus Alerting Rules (monitoring/prometheus/alerts.yml)
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th scope="col" className="px-5 py-2.5">Alert Name</th>
                        <th scope="col" className="px-5 py-2.5">Severity</th>
                        <th scope="col" className="px-5 py-2.5">Threshold &amp; Duration</th>
                        <th scope="col" className="px-5 py-2.5">Rationale</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {ALERT_RULES.map((rule) => (
                        <tr key={rule.name}>
                          <td className="px-5 py-3 font-mono text-xs text-slate-900 whitespace-nowrap">
                            {rule.name}
                          </td>
                          <td
                            className={`px-5 py-3 text-xs font-semibold whitespace-nowrap ${
                              rule.severity === 'Critical' ? 'text-red-700' : 'text-amber-700'
                            }`}
                          >
                            {rule.severity}
                          </td>
                          <td className="px-5 py-3 font-mono text-xs text-slate-700 whitespace-nowrap tabular-nums">
                            {rule.threshold} · for {rule.forDuration}
                          </td>
                          <td className="px-5 py-3 text-xs text-slate-600">{rule.rationale}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {activeSection === 'automation' && (
            <div className="space-y-6">
              <section className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900">
                    Linux System Health Script Behavior
                  </h2>
                </div>
                <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
                  <div>
                    <div className="font-semibold text-slate-900">Collected Telemetry</div>
                    <p className="text-slate-600 mt-1 leading-relaxed">
                      CPU utilization via /proc/stat delta, memory usage from /proc/meminfo, all mounted real filesystems via df -P, 1m/5m/15m load averages, and top 5 processes by memory.
                    </p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900">Exit Codes &amp; Rotation</div>
                    <p className="text-slate-600 mt-1 leading-relaxed">
                      Returns 0 when healthy, 1 on [WARNING], and 2 on [CRITICAL]. Rotates health_log.txt automatically at 1 MiB keeping 3 archives.
                    </p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900">5-Minute Scheduling</div>
                    <p className="text-slate-600 mt-1 leading-relaxed">
                      Includes scripts/cron/system-health.cron and hardened systemd units (system-health.service + system-health.timer).
                    </p>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <CommandSnippet
                  title="Run Health Check with JSON & Custom Thresholds"
                  command="./scripts/system_health.sh --cpu 75 --mem 80 --disk 85 --json"
                />
                <CommandSnippet
                  title="Verify with ShellCheck"
                  command="shellcheck -S warning scripts/system_health.sh"
                />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
