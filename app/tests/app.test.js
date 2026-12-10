import { Writable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createLogger } from '../src/logger.js';
import { createMetricsRegistry } from '../src/metrics.js';
import { createShutdownHandler } from '../src/index.js';

function createMemoryLogger(config) {
  const lines = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      const text = chunk.toString().trim();
      if (text) {
        for (const line of text.split('\n')) {
          lines.push(JSON.parse(line));
        }
      }
      callback();
    },
  });
  const logger = createLogger(config, stream);
  return { logger, lines };
}

function buildTestContext(overrides = {}) {
  const config = loadConfig({
    PORT: '8080',
    LOG_LEVEL: 'info',
    ENVIRONMENT: 'test',
    APP_VERSION: '1.2.3-test',
    ...overrides.env,
  });
  const { logger, lines } = createMemoryLogger(config);
  const metrics = createMetricsRegistry();
  let shuttingDown = false;
  const app = createApp({
    config,
    logger,
    metrics,
    getShuttingDown: () => shuttingDown,
    extraRoutes: overrides.extraRoutes,
  });

  return {
    app,
    config,
    lines,
    metrics,
    setShuttingDown: (val) => {
      shuttingDown = val;
    },
  };
}

describe('loadConfig', () => {
  it('loads defaults when env vars are unset', () => {
    const cfg = loadConfig({});
    expect(cfg).toEqual({
      port: 8080,
      logLevel: 'info',
      environment: 'development',
      appVersion: '1.0.0',
    });
  });

  it('throws on invalid PORT values', () => {
    expect(() => loadConfig({ PORT: 'not-a-port' })).toThrow(/Invalid PORT/);
    expect(() => loadConfig({ PORT: '70000' })).toThrow(/Invalid PORT/);
  });
});

describe('HTTP endpoints', () => {
  it('GET / returns welcome payload with app version', async () => {
    const { app, lines } = buildTestContext();
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: 'Hello from DevOps Task!',
      status: 'running',
      version: '1.2.3-test',
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: 'info',
      method: 'GET',
      path: '/',
      status_code: 200,
    });
    expect(typeof lines[0].timestamp).toBe('string');
    expect(typeof lines[0].latency_ms).toBe('number');
  });

  it('GET /health returns 200 when healthy and 503 when shutting down', async () => {
    const { app, setShuttingDown } = buildTestContext();

    const healthyRes = await request(app).get('/health');
    expect(healthyRes.status).toBe(200);
    expect(healthyRes.body.status).toBe('healthy');
    expect(healthyRes.body.version).toBe('1.2.3-test');
    expect(healthyRes.body.environment).toBe('test');

    setShuttingDown(true);
    const drainingRes = await request(app).get('/health');
    expect(drainingRes.status).toBe(503);
    expect(drainingRes.body.status).toBe('shutting_down');
  });

  it('GET /metrics exposes Prometheus counters and latency histogram', async () => {
    const { app } = buildTestContext();

    await request(app).get('/');
    await request(app).get('/non-existent-path');

    const metricsRes = await request(app).get('/metrics');
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.headers['content-type']).toContain('text/plain');
    expect(metricsRes.text).toContain('http_requests_total{method="GET",path="/",status_code="200"} 1');
    expect(metricsRes.text).toContain('http_errors_total{method="GET",path="/unmatched",status_code="404"} 1');
    expect(metricsRes.text).toContain('http_request_duration_seconds_bucket');
  });

  it('returns 404 JSON for unknown routes and logs warn', async () => {
    const { app, lines } = buildTestContext();
    const res = await request(app).get('/unknown');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: 'Not Found',
      path: '/unknown',
    });
    expect(lines[0]).toMatchObject({
      level: 'warn',
      method: 'GET',
      path: '/unmatched',
      request_path: '/unknown',
      status_code: 404,
    });
  });

  it('handles unhandled errors with 500 JSON and increments error counter', async () => {
    const { app, lines } = buildTestContext({
      extraRoutes: (router) => {
        router.get('/boom', () => {
          throw new Error('simulated failure');
        });
      },
    });

    const res = await request(app).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal Server Error' });

    const metricsRes = await request(app).get('/metrics');
    expect(metricsRes.text).toContain('http_errors_total{method="GET",path="/boom",status_code="500"} 1');
    expect(lines.some((entry) => entry.level === 'error' && entry.status_code === 500)).toBe(true);
  });
});

describe('Graceful shutdown handler', () => {
  it('drains connections and exits with 0 on clean server close', () => {
    const { logger } = createMemoryLogger(loadConfig({}));
    let shuttingDown = false;
    const mockExit = vi.fn();
    const mockServer = {
      close: vi.fn((cb) => cb()),
      closeIdleConnections: vi.fn(),
    };

    const handler = createShutdownHandler({
      server: mockServer,
      logger,
      setShuttingDown: (val) => {
        shuttingDown = val;
      },
      exit: mockExit,
      timeoutMs: 1000,
    });

    handler('SIGTERM');

    expect(shuttingDown).toBe(true);
    expect(mockServer.closeIdleConnections).toHaveBeenCalledTimes(1);
    expect(mockServer.close).toHaveBeenCalledTimes(1);
    expect(mockExit).toHaveBeenCalledWith(0);
  });
});
