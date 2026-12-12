import type { ReactNode } from 'react';
import { AppShell } from '@/components/common/AppShell';

export default function OwnerLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell
      brandHref="/owner"
      nav={[
        { href: '/owner', label: 'Dashboard' },
        { href: '/owner/menu', label: 'Menu' },
        { href: '/owner/orders', label: 'Orders' },
      ]}
    >
      {children}
    </AppShell>
  );
}
