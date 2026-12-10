import pino from 'pino';

export function createLogger(config, destination = pino.destination(1)) {
  return pino(
    {
      level: config.logLevel,
      messageKey: 'message',
      timestamp: () => `,"timestamp":"${new Date().toISOString()}"`,
      formatters: {
        level(label) {
          return { level: label };
        },
      },
      base: {
        environment: config.environment,
        version: config.appVersion,
      },
    },
    destination,
  );
}
