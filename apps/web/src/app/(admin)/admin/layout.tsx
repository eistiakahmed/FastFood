import type { ReactNode } from 'react';
import { AppShell } from '@/components/common/AppShell';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell
      brandHref="/admin"
      nav={[
        { href: '/admin/restaurants', label: 'Restaurants' },
        { href: '/admin/users', label: 'Users' },
        { href: '/admin/orders', label: 'Orders' },
      ]}
    >
      {children}
    </AppShell>
  );
}
