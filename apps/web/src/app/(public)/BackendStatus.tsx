import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ApiRequestError } from '@/lib/api/errors';
import { serverFetch } from '@/lib/api/server';

interface HealthData {
  status: 'ok' | 'degraded';
  services: { database: string; redis: string };
}

async function loadHealth(): Promise<{ health: HealthData } | { error: string | undefined }> {
  try {
    return { health: await serverFetch<HealthData>('/health') };
  } catch (err) {
    return { error: err instanceof ApiRequestError ? err.message : undefined };
  }
}

/** Server component: proves SSR → backend connectivity (replaced by real content in Module 2). */
export async function BackendStatus() {
  const result = await loadHealth();

  if ('error' in result) {
    return (
      <div className="max-w-md">
        <ErrorState title="Backend unreachable" message={result.error} />
      </div>
    );
  }

  const { health } = result;
  return (
    <section className="max-w-md rounded-lg border border-border bg-surface p-4 shadow-card">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Backend</h2>
        <StatusBadge label="Connected" tone="success" />
      </div>
      <p className="mt-2 text-sm text-ink-muted">
        Database {health.services.database} · Redis {health.services.redis}
      </p>
    </section>
  );
}
