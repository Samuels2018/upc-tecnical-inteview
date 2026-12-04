'use client';

import type { Product } from '@upc/contracts';
import { ArrowLeft, Calendar, CalendarClock, Pencil, Tag, User } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { Protected } from '@/components/protected';
import { ApiCallError, fetchProduct, isAdmin } from '@/lib/api';
import { useSession } from '@/lib/session';

function ProductDetailContent({ productId }: { productId: string }) {
  const { token, user } = useSession();
  const admin = isAdmin(user);
  const [product, setProduct] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    void (async () => {
      setLoading(true);
      try {
        const data = await fetchProduct(token, productId);
        if (!cancelled) setProduct(data);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof ApiCallError ? cause.message : 'Failed to load product');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token, productId]);

  return (
    <>
      <AppHeader title="Product detail" />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Link
          href="/"
          className="mb-4 inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back to catalog
        </Link>

        {loading && <p className="text-sm text-slate-500">Loading…</p>}

        {error && (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
            data-testid="detail-error"
          >
            {error}
          </p>
        )}

        {product && (
          <article
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            data-testid="product-detail"
          >
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-slate-500" data-testid="detail-upc">
                  {product.upcCode}
                </p>
                <h1
                  className="mt-1 text-xl font-semibold text-slate-900"
                  data-testid="detail-title"
                >
                  {product.upcDescription}
                </h1>
              </div>
              {admin && (
                <Link
                  href={`/products/${product.id}/edit`}
                  className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500"
                  data-testid="detail-edit"
                >
                  <Pencil className="h-4 w-4" aria-hidden />
                  Edit
                </Link>
              )}
            </div>

            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-2">
                <Tag className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden />
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Category
                  </dt>
                  <dd className="text-sm text-slate-900" data-testid="detail-category">
                    {product.categoryCode}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Tag className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden />
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Subcategory
                  </dt>
                  <dd className="text-sm text-slate-900" data-testid="detail-subcategory">
                    {product.subCategoryCode}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Calendar className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden />
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Date added
                  </dt>
                  <dd className="text-sm text-slate-900" data-testid="detail-date-added">
                    {product.dateAdded}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <CalendarClock className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden />
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Updated
                  </dt>
                  <dd className="text-sm text-slate-900" data-testid="detail-updated">
                    {product.updatedDate}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <User className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden />
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Added by
                  </dt>
                  <dd className="text-sm text-slate-900">{product.addedBy}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <User className="mt-0.5 h-4 w-4 text-slate-400" aria-hidden />
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Modified by
                  </dt>
                  <dd className="text-sm text-slate-900">{product.modifiedBy}</dd>
                </div>
              </div>
            </dl>
          </article>
        )}
      </main>
    </>
  );
}

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  return (
    <Protected>
      {id ? <ProductDetailContent productId={id} /> : <p>Missing product id</p>}
    </Protected>
  );
}
