import express from 'express';

function resolveNormalizedPath(req) {
  if (req.route && typeof req.route.path === 'string') {
    const base = req.baseUrl || '';
    return `${base}${req.route.path}` || '/';
  }
  return '/unmatched';
}

export function createApp({
  config,
  logger,
  metrics,
  getShuttingDown = () => false,
  extraRoutes = null,
}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use((req, res, next) => {
    const startNs = process.hrtime.bigint();

    res.on('finish', () => {
      const durationNs = process.hrtime.bigint() - startNs;
      const durationSeconds = Number(durationNs) / 1e9;
      const latencyMs = Number((Number(durationNs) / 1e6).toFixed(3));
      const normalizedPath = resolveNormalizedPath(req);
      const statusCode = String(res.statusCode);

      const labels = {
        method: req.method,
        path: normalizedPath,
        status_code: statusCode,
      };

      metrics.httpRequestsTotal.inc(labels);
      metrics.httpRequestDurationSeconds.observe(labels, durationSeconds);

      if (res.statusCode >= 400) {
        metrics.httpErrorsTotal.inc(labels);
      }

      const logPayload = {
        method: req.method,
        path: normalizedPath,
        request_path: req.originalUrl,
        status_code: res.statusCode,
        latency_ms: latencyMs,
      };

      if (res.statusCode >= 500) {
        logger.error(logPayload, 'request failed');
      } else if (res.statusCode >= 400) {
        logger.warn(logPayload, 'request returned client error');
      } else {
        logger.info(logPayload, 'request completed');
      }
    });

    next();
  });

  app.get('/', (_req, res) => {
    res.status(200).json({
      message: 'Hello from DevOps Task!',
      status: 'running',
      version: config.appVersion,
    });
  });

  app.get('/health', (_req, res) => {
    if (getShuttingDown()) {
      res.status(503).json({
        status: 'shutting_down',
        version: config.appVersion,
        environment: config.environment,
      });
      return;
    }

    res.status(200).json({
      status: 'healthy',
      version: config.appVersion,
      environment: config.environment,
      uptime_seconds: Math.floor(process.uptime()),
    });
  });

  app.get('/metrics', async (_req, res, next) => {
    try {
      res.set('Content-Type', metrics.register.contentType);
      const output = await metrics.register.metrics();
      res.status(200).send(output);
    } catch (err) {
      next(err);
    }
  });

  if (typeof extraRoutes === 'function') {
    extraRoutes(app);
  }

  app.use((req, res) => {
    res.status(404).json({
      error: 'Not Found',
      path: req.path,
    });
  });

  app.use((err, req, res, _next) => {
    logger.error(
      {
        method: req.method,
        path: resolveNormalizedPath(req),
        request_path: req.originalUrl,
        status_code: 500,
        err: err?.message || 'Unknown error',
      },
      'unhandled application error',
    );
    res.status(500).json({
      error: 'Internal Server Error',
    });
  });

  return app;
}
