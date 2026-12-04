'use client';

import { LogOut, ShieldCheck, User } from 'lucide-react';
import { useSession } from '@/lib/session';

/** Top bar with the current user, role badge and logout. */
export function AppHeader({ title }: { title: string }) {
  const { user, logout } = useSession();

  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
            UPC
          </span>
          <div>
            <h1 className="text-sm font-semibold text-slate-900 sm:text-base">{title}</h1>
            {user && (
              <p className="flex items-center gap-1 text-xs text-slate-500">
                <User className="h-3 w-3" aria-hidden />
                {user.username}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {user && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                user.role === 'admin'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
              data-testid="role-badge"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              {user.role}
            </span>
          )}
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            data-testid="logout-button"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden />
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}
