import type { ReactNode } from 'react';
import { AppShell } from '@/components/common/AppShell';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell
      brandHref="/"
      nav={[
        { href: '/login', label: 'Sign in' },
        { href: '/register', label: 'Create account' },
      ]}
    >
      {children}
    </AppShell>
  );
}
