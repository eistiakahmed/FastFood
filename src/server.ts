import http from 'http';
import app from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { disconnectDatabase } from './config/db';
import { disconnectRedis } from './config/redis';
import { closeSocketServer, initSocketServer } from './sockets';

const server = http.createServer(app);
initSocketServer(server);

server.listen(env.PORT, () => {
  logger.info(`FoodNest API listening on port ${env.PORT} (${env.NODE_ENV})`);
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${signal} received, shutting down gracefully`);

  // Drop idle keep-alive connections (held open by the reverse proxy) so the
  // close callback isn't blocked until the force-exit timeout on every deploy.
  server.closeIdleConnections();

  server.close(async () => {
    await Promise.allSettled([closeSocketServer(), disconnectDatabase(), disconnectRedis()]);
    process.exit(0);
  });

  // Force exit if connections hang beyond 10s
  setTimeout(() => {
    logger.error('Graceful shutdown timed out, forcing exit');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled rejection', { reason: String(reason) });
  void shutdown('unhandledRejection');
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception', { message: err.message, stack: err.stack });
  process.exit(1);
});

server.on('error', (err) => {
  logger.error('Server error', { message: err.message });
  process.exit(1);
});
