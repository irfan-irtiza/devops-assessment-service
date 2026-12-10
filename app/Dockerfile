# syntax=docker/dockerfile:1.7
#
# Production image for the DevOps assessment service.
# Multi-stage build: `deps` installs production dependencies, `runtime` ships
# only the Node.js runtime, the app source and node_modules. No build tools,
# no shell-based package manager step and no root user in the final image.
#
# Base image is pinned to an exact version tag (Node 22.14.0 on Alpine 3.21).
# ------------------------------------------------------------------------------
# Stage 1: install production dependencies only
# ------------------------------------------------------------------------------
FROM node:22.14.0-alpine3.21 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# --omit=dev keeps devDependencies (eslint, vitest, supertest) out of the image.
# --ignore-scripts blocks package install scripts from running at build time.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
 && npm cache clean --force

# ------------------------------------------------------------------------------
# Stage 2: minimal runtime image
# ------------------------------------------------------------------------------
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

# Application configuration defaults. Every value is overridable at runtime
# through environment variables (docker compose, docker run -e, Kubernetes).
ENV NODE_ENV=production \
    PORT=8080 \
    LOG_LEVEL=info \
    ENVIRONMENT=production \
    APP_VERSION=${APP_VERSION}

# Dedicated unprivileged user (UID/GID 10001) matching the Kubernetes and
# Compose securityContext / user settings.
RUN addgroup -g 10001 -S app \
 && adduser -u 10001 -S -G app -h /app app

WORKDIR /app

COPY --from=deps --chown=10001:10001 /app/node_modules ./node_modules
COPY --chown=10001:10001 package.json ./
COPY --chown=10001:10001 src ./src

USER 10001:10001
EXPOSE 8080

# Liveness check based on the /health endpoint. Uses the Node runtime so that
# no shell or curl binary is needed inside the image.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/health').then(function (r) { process.exit(r.ok ? 0 : 1); }).catch(function () { process.exit(1); })"

# The app drains connections on SIGTERM within 10s (see app/src/index.js).
STOPSIGNAL SIGTERM

ENTRYPOINT ["node", "src/index.js"]
