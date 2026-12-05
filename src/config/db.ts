import { PrismaClient } from '@prisma/client';
import { env } from './env';

export type DependencyStatus = 'up' | 'down';

export const prisma = new PrismaClient({
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

export async function checkDatabaseHealth(): Promise<DependencyStatus> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return 'up';
  } catch {
    return 'down';
  }
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
