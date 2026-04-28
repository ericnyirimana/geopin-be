import './config/env'; // Validates env vars before anything else
import app from './app';
import { config } from './config/env';
import { logger } from './utils/logger';
import prisma from './db/prisma';

const PORT = config.PORT;

async function start() {
  // Verify database connection
  try {
    await prisma.$connect();
    logger.info('✅ Database connected');
  } catch (err) {
    logger.error('❌ Database connection failed', { error: err instanceof Error ? err.message : err });
    process.exit(1);
  }

  const server = app.listen(PORT, () => {
    logger.info(`🚀 GeoPin API running on port ${PORT}`, { env: config.NODE_ENV, port: PORT });
  });

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info(`${signal} received, shutting down gracefully`);
    server.close(async () => {
      await prisma.$disconnect();
      logger.info('Server closed');
      process.exit(0);
    });
    // Force close after 10s
    setTimeout(() => process.exit(1), 10000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', { reason });
  });

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { error: err.message, stack: err.stack });
    process.exit(1);
  });
}

start();
