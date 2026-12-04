'use client';

import { Activity, Database, HeartPulse, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { Protected } from '@/components/protected';
import { fetchHealth } from '@/lib/api';

type HealthPayload = Awaited<ReturnType<typeof fetchHealth>>;

function HealthBadge({ status }: { status: string }) {
  const ok = status === 'ok';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
        ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
      }`}
      data-testid={`health-${status}`}
    >
      {status}
    </span>
  );
}

function HealthContent() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoading(true);
      try {
        const data = await fetchHealth();
        if (!cancelled) setHealth(data);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Health check failed');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <AppHeader title="System health" />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Link
          href="/"
          className="mb-4 inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          ← Back to catalog
        </Link>

        {loading && (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Checking services…
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {health && (
          <div
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            data-testid="health-panel"
          >
            <div className="mb-4 flex items-center gap-2">
              <HeartPulse className="h-5 w-5 text-indigo-600" aria-hidden />
              <h1 className="text-lg font-semibold text-slate-900">
                Overall status: <HealthBadge status={health.status} />
              </h1>
            </div>

            <ul className="divide-y divide-slate-100">
              <li className="flex items-center justify-between py-3">
                <span className="flex items-center gap-2 text-sm text-slate-700">
                  <Activity className="h-4 w-4 text-slate-400" aria-hidden />
                  API
                </span>
                <HealthBadge status={health.info.api?.status ?? 'error'} />
              </li>
              <li className="flex items-center justify-between py-3">
                <span className="flex items-center gap-2 text-sm text-slate-700">
                  <Database className="h-4 w-4 text-slate-400" aria-hidden />
                  PostgreSQL
                </span>
                <HealthBadge status={health.info.database?.status ?? 'error'} />
              </li>
            </ul>

            {Object.keys(health.error).length > 0 && (
              <div className="mt-4 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
                <pre className="whitespace-pre-wrap">{JSON.stringify(health.error, null, 2)}</pre>
              </div>
            )}
          </div>
        )}
      </main>
    </>
  );
}

export default function HealthPage() {
  return (
    <Protected>
      <HealthContent />
    </Protected>
  );
}
