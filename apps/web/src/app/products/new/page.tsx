'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ProductForm } from '@/components/product-form';
import { Protected } from '@/components/protected';
import { fetchProducts } from '@/lib/api';
import { useSession } from '@/lib/session';

function NewProductContent() {
  const router = useRouter();
  const { token } = useSession();
  const [knownUpcs, setKnownUpcs] = useState<Set<string> | undefined>(undefined);

  useEffect(() => {
    if (!token) return;
    void (async () => {
      try {
        const list = await fetchProducts(token, { limit: 500 });
        setKnownUpcs(new Set(list.map((product) => product.upcCode)));
      } catch {
        // Duplicate checking is best-effort; the API still enforces uniqueness.
        setKnownUpcs(new Set());
      }
    })();
  }, [token]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <Link
        href="/"
        className="mb-4 inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to catalog
      </Link>
      <h1 className="mb-4 text-lg font-semibold text-slate-900">New product</h1>
      <ProductForm
        mode="create"
        knownUpcs={knownUpcs}
        onSaved={() => router.push('/')}
        onBack={() => router.push('/')}
      />
    </main>
  );
}

export default function NewProductPage() {
  return (
    <Protected>
      <NewProductContent />
    </Protected>
  );
}
