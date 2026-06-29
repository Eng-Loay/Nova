'use client';

import { usePathname } from 'next/navigation';
import { Toaster } from '@/components/ui/toaster';

export function AppToaster() {
  const pathname = usePathname();
  if (pathname?.includes('/ai-call')) return null;
  return <Toaster />;
}
