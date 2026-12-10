# Production image for the DevOps assessment service.
#
# Stage `deps` installs production dependencies only.
# Stage `runtime` ships the Node.js runtime, the app source and node_modules,
# and runs as the unprivileged user 10001.

FROM node:22.14.0-alpine3.21 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# --omit=dev keeps eslint, vitest and supertest out of the image.
# --ignore-scripts blocks package install scripts at build time.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:22.14.0-alpine3.21 AS runtime

ARG APP_VERSION=1.0.0
ARG GIT_SHA=unknown
ARG BUILD_DATE=unknown

LABEL org.opencontainers.image.title="devops-assessment-app" \
      org.opencontainers.image.description="Node.js Express service with Prometheus metrics and structured JSON logs" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${GIT_SHA}" \
      org.opencontainers.image.created="${BUILD_DATE}" \
      org.opencontainers.image.base.name="docker.io/library/node:22.14.0-alpine3.21"

# Defaults only. Every value is overridable at runtime with environment
# variables (docker compose, docker run -e, Kubernetes ConfigMap).
ENV NODE_ENV=production \
    PORT=8080 \
    LOG_LEVEL=info \
    ENVIRONMENT=production \
    APP_VERSION=${APP_VERSION}

# UID/GID 10001 matches the Kubernetes securityContext and the Compose user.
RUN addgroup -g 10001 -S app \
 && adduser -u 10001 -S -G app -h /app app

WORKDIR /app

COPY --from=deps --chown=10001:10001 /app/node_modules ./node_modules
COPY --chown=10001:10001 package.json ./
COPY --chown=10001:10001 src ./src

USER 10001:10001

EXPOSE 8080

# Liveness check on /health. Uses the Node runtime, so the image needs no
# curl or shell binary. Exit 0 when healthy, 1 when not.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/health').then(function (r) { process.exit(r.ok ? 0 : 1); }).catch(function () { process.exit(1); })"

ENTRYPOINT ["node", "src/index.js"]
