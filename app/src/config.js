export function loadConfig(env = process.env) {
  const rawPort = env.PORT ?? '8080';
  const port = Number.parseInt(rawPort, 10);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT environment variable: "${rawPort}"`);
  }

  return {
    port,
    logLevel: env.LOG_LEVEL || 'info',
    environment: env.ENVIRONMENT || 'development',
    appVersion: env.APP_VERSION || '1.0.0',
  };
}
