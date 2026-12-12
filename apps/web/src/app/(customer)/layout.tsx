import type { ReactNode } from 'react';
import { AppShell } from '@/components/common/AppShell';

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell
      brandHref="/restaurants"
      nav={[
        { href: '/restaurants', label: 'Restaurants' },
        { href: '/orders', label: 'Orders' },
        { href: '/cart', label: 'Cart' },
      ]}
    >
      {children}
    </AppShell>
  );
}
