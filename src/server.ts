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

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  logger.info(`${signal} received, shutting down gracefully`);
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
