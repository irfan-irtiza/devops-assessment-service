import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createLogger } from './logger.js';
import { createMetricsRegistry } from './metrics.js';

export function createShutdownHandler({ server, logger, setShuttingDown, exit = process.exit, timeoutMs = 10000 }) {
  let shuttingDownTriggered = false;

  return (signal) => {
    if (shuttingDownTriggered) {
      return;
    }
    shuttingDownTriggered = true;
    setShuttingDown(true);

    logger.info({ signal }, 'graceful shutdown initiated, draining connections');

    const forceTimer = setTimeout(() => {
      logger.error({ signal, timeoutMs }, 'graceful shutdown timed out, forcing exit');
      exit(1);
    }, timeoutMs);
    forceTimer.unref();

    server.close((err) => {
      clearTimeout(forceTimer);
      if (err) {
        logger.error({ err: err.message }, 'error closing HTTP server');
        exit(1);
        return;
      }
      logger.info({ signal }, 'HTTP server closed cleanly');
      exit(0);
    });

    if (typeof server.closeIdleConnections === 'function') {
      server.closeIdleConnections();
    }
  };
}

export function startServer() {
  const config = loadConfig();
  const logger = createLogger(config);
  const metrics = createMetricsRegistry();

  let isShuttingDown = false;
  const app = createApp({
    config,
    logger,
    metrics,
    getShuttingDown: () => isShuttingDown,
  });

  const server = app.listen(config.port, '0.0.0.0', () => {
    logger.info({ port: config.port }, 'server listening');
  });

  const shutdown = createShutdownHandler({
    server,
    logger,
    setShuttingDown: (value) => {
      isShuttingDown = value;
    },
  });

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return { app, server, logger, config };
}

const isMainModule =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  startServer();
}
