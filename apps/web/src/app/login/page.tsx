'use client';

import { Eye, EyeOff, Loader2, Lock, LogIn, User } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiCallError } from '@/lib/api';
import { useSession } from '@/lib/session';

/** Login page (HU-03): demo credentials + X-Jwt-Secret handled by the API client. */
export default function LoginPage() {
  const { login, token, isLoading } = useSession();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Already signed in → go to the catalog.
  if (!isLoading && token) {
    router.replace('/');
    return null;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await login(username.trim(), password);
      router.replace('/');
    } catch (cause) {
      setError(cause instanceof ApiCallError ? cause.message : 'Login failed. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white">
            UPC
          </span>
          <h1 className="text-xl font-semibold text-slate-900">Product Catalog</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to manage products</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          data-testid="login-form"
          noValidate
        >
          <label className="block text-sm font-medium text-slate-700" htmlFor="username">
            Username
          </label>
          <div className="relative mt-1.5 mb-4">
            <User
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              placeholder="admin@prueba.local"
              data-testid="username-input"
            />
          </div>

          <label className="block text-sm font-medium text-slate-700" htmlFor="password">
            Password
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-10 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              placeholder="••••••••"
              data-testid="password-input"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
              data-testid="login-error"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60"
            data-testid="login-submit"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <LogIn className="h-4 w-4" aria-hidden />
            )}
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>

          <div className="mt-5 rounded-md bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
            <p className="font-medium text-slate-700">Demo accounts</p>
            <p className="mt-1">
              admin@prueba.local / Admin123!
              <br />
              manager@prueba.local / Manager123!
            </p>
          </div>
        </form>
      </div>
    </main>
  );
}
