import type { ReactNode } from 'react';
import Link from 'next/link';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="mb-6 text-2xl font-bold tracking-tight text-accent">
        FoodNest
      </Link>
      <div className="w-full max-w-md rounded-lg border border-border bg-surface p-6 shadow-card">
        {children}
      </div>
    </div>
  );
}
