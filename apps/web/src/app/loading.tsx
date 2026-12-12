import { Skeleton } from '@/components/ui/Skeleton';

export default function RootLoading() {
  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-10" aria-busy>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-80" />
      <Skeleton className="h-40 w-full" />
    </main>
  );
}
