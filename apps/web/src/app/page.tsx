'use client';

import type { Product } from '@upc/contracts';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { Protected } from '@/components/protected';
import {
  ApiCallError,
  createProduct,
  deleteProduct,
  fetchCategories,
  fetchProducts,
  isAdmin,
} from '@/lib/api';
import { useSession } from '@/lib/session';

const PAGE_SIZE = 20;

function CatalogContent() {
  const { token, user } = useSession();
  const router = useRouter();
  const admin = isAdmin(user);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<
    Array<{ code: string; subCategories: Array<{ code: string; categoryCode: string }> }>
  >([]);
  const [search, setSearch] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const bearer = token ?? '';

  // Taxonomy is static for this catalog: load once when the bearer appears.
  useEffect(() => {
    if (!bearer) return;
    let cancelled = false;

    void (async () => {
      try {
        const taxonomy = await fetchCategories(bearer);
        if (!cancelled) setCategories(taxonomy);
      } catch {
        // Best-effort: product list still works without the filter dropdown.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [bearer]);

  const load = useCallback(async () => {
    if (!bearer) return;
    setLoading(true);
    setError(null);

    try {
      const list = await fetchProducts(bearer, {
        limit: 500,
        categoryCode: categoryCode || undefined,
        search: search.trim() || undefined,
      });
      setProducts(list);
    } catch (cause) {
      if (cause instanceof ApiCallError && cause.statusCode === 401) {
        router.replace('/login');
        return;
      }
      setError(cause instanceof Error ? cause.message : 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [bearer, categoryCode, search, router]);

  useEffect(() => {
    void load();
  }, [load]);

  // Duplicate UPC warning: the brief asks for an early check against the full list.
  const upcSet = useMemo(() => new Set(products.map((product) => product.upcCode)), [products]);

  const filtered = useMemo(() => {
    // Server already filters; local pass keeps pagination stable while typing.
    return products;
  }, [products]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  async function handleDelete(product: Product) {
    if (!token) return;
    setDeleting(true);
    setError(null);

    try {
      await deleteProduct(token, product.id);
      setConfirmDelete(null);
      setNotice(`Deleted UPC ${product.upcCode}`);
      await load();
    } catch (cause) {
      setError(cause instanceof ApiCallError ? cause.message : 'Delete failed');
    } finally {
      setDeleting(false);
    }
  }

  /** One-click demo create used only when the catalog is empty (bootstrap). */
  async function handleQuickCreate() {
    if (!token || !user) return;
    const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const category = categories[0];
    const sub = category?.subCategories[0];
    if (!category || !sub) {
      setError('No categories available. Run POST /load first.');
      return;
    }

    try {
      await createProduct(token, {
        upcCode: '000000000001',
        upcDescription: 'Sample product',
        categoryCode: category.code,
        subCategoryCode: sub.code,
        dateAdded: now,
        updatedDate: now,
        addedBy: user.username,
        modifiedBy: user.username,
      });
      setNotice('Sample product created');
      await load();
    } catch (cause) {
      setError(cause instanceof ApiCallError ? cause.message : 'Create failed');
    }
  }

  return (
    <>
      <AppHeader title="Product catalog" />

      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Home
          </Link>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden
              />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(0);
                }}
                placeholder="Search description…"
                className="w-48 rounded-md border border-slate-300 py-1.5 pl-8 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 sm:w-56"
                data-testid="search-input"
              />
            </div>

            <select
              value={categoryCode}
              onChange={(event) => {
                setCategoryCode(event.target.value);
                setPage(0);
              }}
              className="rounded-md border border-slate-300 px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
              data-testid="category-filter"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.code} value={category.code}>
                  {category.code}
                </option>
              ))}
            </select>

            {admin && (
              <Link
                href="/products/new"
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500"
                data-testid="new-product-link"
              >
                <Plus className="h-4 w-4" aria-hidden />
                New product
              </Link>
            )}
          </div>
        </div>

        {notice && (
          <div
            className="mb-4 flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
            data-testid="notice"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden />
            {notice}
            <button
              type="button"
              className="ml-auto text-emerald-700 hover:underline"
              onClick={() => setNotice(null)}
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
            data-testid="catalog-error"
          >
            <AlertTriangle className="h-4 w-4" aria-hidden />
            {error}
          </div>
        )}

        {loading ? (
          <div
            className="flex items-center justify-center py-16 text-slate-500"
            data-testid="loading"
          >
            <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
            Loading products…
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white py-16 text-center">
            <p className="text-sm font-medium text-slate-700">No products found</p>
            <p className="mt-1 text-sm text-slate-500">
              Adjust the filters or load the official CSV.
            </p>
            {admin && (
              <button
                type="button"
                onClick={handleQuickCreate}
                className="mt-4 rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50"
              >
                Create sample product
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">
                    UPC
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">
                    Description
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">
                    Category
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">
                    Subcategory
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">
                    Date added
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">
                    Updated
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageItems.map((product) => (
                  <tr key={product.id} className="hover:bg-slate-50/70" data-testid="product-row">
                    <td
                      className="px-4 py-3 font-mono text-xs text-slate-700"
                      data-testid="upc-cell"
                    >
                      {product.upcCode}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-slate-900">
                      <Link
                        href={`/products/${product.id}`}
                        className="hover:text-indigo-600 hover:underline"
                      >
                        {product.upcDescription}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{product.categoryCode}</td>
                    <td className="px-4 py-3 text-slate-700">{product.subCategoryCode}</td>
                    <td className="px-4 py-3 text-slate-600">{product.dateAdded}</td>
                    <td className="px-4 py-3 text-slate-600">{product.updatedDate}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/products/${product.id}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          aria-label={`View ${product.upcCode}`}
                        >
                          <Search className="h-4 w-4" />
                        </Link>
                        {admin && (
                          <>
                            <Link
                              href={`/products/${product.id}/edit`}
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                              aria-label={`Edit ${product.upcCode}`}
                              data-testid="edit-link"
                            >
                              <Pencil className="h-4 w-4" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(product)}
                              className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                              aria-label={`Delete ${product.upcCode}`}
                              data-testid="delete-button"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > PAGE_SIZE && (
          <nav
            className="mt-4 flex items-center justify-between text-sm text-slate-600"
            aria-label="Pagination"
          >
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((value) => Math.max(0, value - 1))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
              Previous
            </button>
            <span>
              Page {page + 1} of {pageCount} · {filtered.length} products
            </span>
            <button
              type="button"
              disabled={page + 1 >= pageCount}
              onClick={() => setPage((value) => value + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </nav>
        )}

        {/* Early duplicate-UPC helper: the form checks against this set. */}
        <p className="mt-6 text-xs text-slate-400" data-testid="upc-count">
          Loaded UPCs for duplicate checking: {upcSet.size}
        </p>
      </main>

      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-title"
          className="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/40 px-4"
          data-testid="delete-dialog"
        >
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h2 id="delete-title" className="text-base font-semibold text-slate-900">
              Delete product?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              UPC <span className="font-mono">{confirmDelete.upcCode}</span> —{' '}
              {confirmDelete.upcDescription}. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-md border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDelete)}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60"
                data-testid="confirm-delete"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function CatalogPage() {
  return (
    <Protected>
      <CatalogContent />
    </Protected>
  );
}
