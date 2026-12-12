import Link from 'next/link';
import { EmptyState } from '@/components/common/EmptyState';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <EmptyState
        title="Page not found"
        description="The page you are looking for does not exist or has moved."
        action={
          <Link href="/" className="text-sm font-medium text-accent hover:underline">
            Back to home
          </Link>
        }
      />
    </main>
  );
}
