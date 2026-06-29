'use client';

import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { LoginForm } from '@/components/auth/login-form';

export default function NovaLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gradient-to-br from-[#030014] via-indigo-950 to-[#030014] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
        </div>
      }
    >
      <LoginForm defaultRedirect="/ai-call" fallbackRedirect="/ai-call" variant="nova" />
    </Suspense>
  );
}
