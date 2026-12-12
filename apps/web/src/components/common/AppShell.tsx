import type { ReactNode } from 'react';
import Link from 'next/link';

interface NavLink {
  href: string;
  label: string;
}

interface AppShellProps {
  brandHref: string;
  nav?: NavLink[];
  children: ReactNode;
}

/** Shared page chrome for every role layout. Nav entries are added per module. */
export function AppShell({ brandHref, nav = [], children }: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <Link href={brandHref} className="text-lg font-bold tracking-tight text-accent">
            FoodNest
          </Link>
          {nav.length > 0 ? (
            <nav aria-label="Primary" className="flex items-center gap-1">
              {nav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex h-11 items-center rounded-md px-3 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
