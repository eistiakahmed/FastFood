import { Suspense } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { BackendStatus } from './BackendStatus';

export default function HomePage() {
  return (
    <>
      <PageHeader
        title="FoodNest"
        description="Foundation is ready. Feature modules are added one at a time."
      />
      <Suspense fallback={<Skeleton className="h-20 w-full max-w-md" />}>
        <BackendStatus />
      </Suspense>
    </>
  );
}
