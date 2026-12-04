'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useSession } from '@/lib/session';

/**
 * Client-side route guard. Unauthenticated visitors are redirected to `/login`.
 * The API also enforces auth server-side; this only improves UX.
 */
export function Protected({ children }: { children: React.ReactNode }) {
  const { token, isLoading } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && token === null) {
      router.replace('/login');
    }
  }, [isLoading, token, router]);

  if (isLoading || token === null) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-slate-500" data-testid="loading">
          Loading…
        </p>
      </main>
    );
  }

  return <>{children}</>;
}
