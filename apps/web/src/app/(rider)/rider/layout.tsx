import type { ReactNode } from 'react';
import { AppShell } from '@/components/common/AppShell';

export default function RiderLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell
      brandHref="/rider"
      nav={[
        { href: '/rider', label: 'Available' },
        { href: '/rider/active', label: 'Active' },
      ]}
    >
      {children}
    </AppShell>
  );
}
