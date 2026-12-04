'use client';

import type { Product } from '@upc/contracts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ApiCallError,
  fetchCategories,
  fetchProduct,
  patchProduct,
  updateProduct,
} from '@/lib/api';
import { useSession } from '@/lib/session';

interface ProductFormProps {
  mode: 'create' | 'edit';
  productId?: string;
  /** Pre-filled UPC for create-from-duplicate flows. */
  initialUpc?: string;
  /** Known UPCs from the full list → early duplicate warning (HU-E3). */
  knownUpcs?: ReadonlySet<string>;
  onSaved?: (product: Product) => void;
  onBack?: () => void;
}

function toLocalInput(iso: string): string {
  // datetime-local wants YYYY-MM-DDTHH:mm; keep UTC wall-clock from the API value.
  return iso.replace(/Z$/, '').slice(0, 16);
}

function toIsoUtc(local: string): string {
  if (!local) return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const date = new Date(local);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date');
  }
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Shared create/edit form with:
 * - Zod-backed client validation via the shared contracts on the API side
 * - Dependent Category → SubCategory selection
 * - Early duplicate UPC warning against the known product list
 */
export function ProductForm({
  mode,
  productId,
  initialUpc = '',
  knownUpcs,
  onSaved,
  onBack,
}: ProductFormProps) {
  const { token, user } = useSession();
  const admin = Boolean(user?.role === 'admin');

  const [categories, setCategories] = useState<
    Array<{ code: string; subCategories: Array<{ code: string; categoryCode: string }> }>
  >([]);
  const [upcCode, setUpcCode] = useState(initialUpc);
  const [upcDescription, setUpcDescription] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [subCategoryCode, setSubCategoryCode] = useState('');
  const [dateAdded, setDateAdded] = useState('');
  const [updatedDate, setUpdatedDate] = useState('');
  const [addedBy, setAddedBy] = useState(user?.username ?? '');
  const [modifiedBy, setModifiedBy] = useState(user?.username ?? '');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(mode === 'edit');

  const bearer = token ?? '';
  const nowLocal = useMemo(() => toLocalInput(new Date().toISOString()), []);

  const subOptions = useMemo(() => {
    const category = categories.find((item) => item.code === categoryCode);
    return category?.subCategories ?? [];
  }, [categories, categoryCode]);

  const duplicateUpc = useMemo(() => {
    const normalized = upcCode.trim();
    if (normalized.length !== 12) return false;
    if (!knownUpcs) return false;
    // On edit the current product's own UPC is not a duplicate.
    if (mode === 'edit' && normalized === initialUpc) return false;
    return knownUpcs.has(normalized);
  }, [upcCode, knownUpcs, mode, initialUpc]);

  const loadTaxonomy = useCallback(async () => {
    if (!bearer) return;
    try {
      const list = await fetchCategories(bearer);
      setCategories(list);
    } catch (cause) {
      setError(cause instanceof ApiCallError ? cause.message : 'Failed to load categories');
    }
  }, [bearer]);

  const loadProduct = useCallback(async () => {
    if (!bearer || !productId) return;
    setLoading(true);
    try {
      const product = await fetchProduct(bearer, productId);
      setUpcCode(product.upcCode);
      setUpcDescription(product.upcDescription);
      setCategoryCode(product.categoryCode);
      setSubCategoryCode(product.subCategoryCode);
      setDateAdded(toLocalInput(product.dateAdded));
      setUpdatedDate(toLocalInput(product.updatedDate));
      setAddedBy(product.addedBy);
      setModifiedBy(product.modifiedBy);
    } catch (cause) {
      setError(cause instanceof ApiCallError ? cause.message : 'Failed to load product');
    } finally {
      setLoading(false);
    }
  }, [bearer, productId]);

  useEffect(() => {
    void loadTaxonomy();
  }, [loadTaxonomy]);

  useEffect(() => {
    if (mode === 'edit') {
      void loadProduct();
    } else {
      setDateAdded(nowLocal);
      setUpdatedDate(nowLocal);
    }
  }, [mode, loadProduct, nowLocal]);

  // Reset subcategory when the category changes.
  useEffect(() => {
    if (subOptions.length > 0 && !subOptions.some((item) => item.code === subCategoryCode)) {
      setSubCategoryCode(subOptions[0]?.code ?? '');
    }
  }, [subOptions, subCategoryCode]);

  function validate(): boolean {
    const errors: Record<string, string> = {};

    if (!/^\d{12}$/.test(upcCode.trim())) {
      errors.upcCode = 'UPC must be exactly 12 digits';
    } else if (duplicateUpc) {
      errors.upcCode = `UPC ${upcCode.trim()} already exists in the catalog`;
    }

    if (upcDescription.trim().length < 1) {
      errors.upcDescription = 'Description is required';
    } else if (upcDescription.trim().length > 255) {
      errors.upcDescription = 'Description must be 255 characters or fewer';
    }

    if (!categoryCode) errors.categoryCode = 'Category is required';
    if (!subCategoryCode) errors.subCategoryCode = 'Subcategory is required';

    try {
      toIsoUtc(dateAdded);
    } catch {
      errors.dateAdded = 'Invalid date added';
    }

    try {
      toIsoUtc(updatedDate);
    } catch {
      errors.updatedDate = 'Invalid updated date';
    }

    if (!addedBy.trim()) errors.addedBy = 'addedBy is required';
    if (!modifiedBy.trim()) errors.modifiedBy = 'modifiedBy is required';

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!token || !user) {
      setError('You must be signed in');
      return;
    }

    if (!validate()) return;

    setSaving(true);

    const payload = {
      upcCode: upcCode.trim(),
      upcDescription: upcDescription.trim(),
      categoryCode,
      subCategoryCode,
      dateAdded: toIsoUtc(dateAdded),
      updatedDate: toIsoUtc(updatedDate),
      addedBy: addedBy.trim(),
      modifiedBy: modifiedBy.trim(),
    };

    try {
      const saved =
        mode === 'edit' && productId
          ? await updateProduct(token, productId, payload)
          : await createProductSafe(token, payload);

      onSaved?.(saved);
    } catch (cause) {
      if (cause instanceof ApiCallError) {
        setError(cause.message);
        if (cause.statusCode === 409 && cause.message.includes(upcCode.trim())) {
          setFieldErrors((current) => ({
            ...current,
            upcCode: cause.message,
          }));
        }
      } else {
        setError(cause instanceof Error ? cause.message : 'Save failed');
      }
    } finally {
      setSaving(false);
    }
  }

  async function createProductSafe(jwt: string, body: Omit<Product, 'id'>): Promise<Product> {
    const { createProduct } = await import('@/lib/api');
    return createProduct(jwt, body);
  }

  if (loading) {
    return <p className="py-10 text-center text-sm text-slate-500">Loading form…</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" data-testid="product-form" noValidate>
      {error && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
          data-testid="form-error"
        >
          {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">
          UPC
          <input
            type="text"
            inputMode="numeric"
            pattern="\d{12}"
            maxLength={12}
            value={upcCode}
            onChange={(event) => setUpcCode(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            data-testid="upc-input"
            required
          />
          {fieldErrors.upcCode && (
            <span className="mt-1 block text-xs text-red-600" data-testid="upc-error">
              {fieldErrors.upcCode}
            </span>
          )}
          {duplicateUpc && !fieldErrors.upcCode && (
            <span className="mt-1 block text-xs text-amber-700" data-testid="duplicate-upc-warning">
              Warning: this UPC already exists — saving will fail with 409
            </span>
          )}
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Description
          <input
            type="text"
            maxLength={255}
            value={upcDescription}
            onChange={(event) => setUpcDescription(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            data-testid="description-input"
            required
          />
          {fieldErrors.upcDescription && (
            <span className="mt-1 block text-xs text-red-600">{fieldErrors.upcDescription}</span>
          )}
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Category
          <select
            value={categoryCode}
            onChange={(event) => setCategoryCode(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            data-testid="category-select"
            required
          >
            <option value="">Select category…</option>
            {categories.map((category) => (
              <option key={category.code} value={category.code}>
                {category.code}
              </option>
            ))}
          </select>
          {fieldErrors.categoryCode && (
            <span className="mt-1 block text-xs text-red-600">{fieldErrors.categoryCode}</span>
          )}
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Subcategory
          <select
            value={subCategoryCode}
            onChange={(event) => setSubCategoryCode(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-100"
            data-testid="subcategory-select"
            disabled={subOptions.length === 0}
            required
          >
            {subOptions.length === 0 && <option value="">Select a category first…</option>}
            {subOptions.map((sub) => (
              <option key={sub.code} value={sub.code}>
                {sub.code}
              </option>
            ))}
          </select>
          {fieldErrors.subCategoryCode && (
            <span className="mt-1 block text-xs text-red-600">{fieldErrors.subCategoryCode}</span>
          )}
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Date added
          <input
            type="datetime-local"
            value={dateAdded}
            onChange={(event) => setDateAdded(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            data-testid="date-added-input"
            required
          />
          {fieldErrors.dateAdded && (
            <span className="mt-1 block text-xs text-red-600">{fieldErrors.dateAdded}</span>
          )}
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Updated date
          <input
            type="datetime-local"
            value={updatedDate}
            onChange={(event) => setUpdatedDate(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            data-testid="updated-date-input"
            required
          />
          {fieldErrors.updatedDate && (
            <span className="mt-1 block text-xs text-red-600">{fieldErrors.updatedDate}</span>
          )}
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Added by
          <input
            type="text"
            maxLength={120}
            value={addedBy}
            onChange={(event) => setAddedBy(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            data-testid="added-by-input"
            required
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Modified by
          <input
            type="text"
            maxLength={120}
            value={modifiedBy}
            onChange={(event) => setModifiedBy(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            data-testid="modified-by-input"
            required
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={saving || !admin}
          className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          data-testid="submit-product"
        >
          {saving ? 'Saving…' : mode === 'edit' ? 'Save changes' : 'Create product'}
        </button>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="rounded-md border border-slate-200 px-4 py-2 text-sm hover:bg-slate-50"
          >
            Cancel
          </button>
        )}
        {!admin && (
          <p className="text-sm text-amber-700" data-testid="role-guard-message">
            Your role is read-only. Switch to the admin account to modify products.
          </p>
        )}
      </div>
    </form>
  );
}

/** PATCH helper re-exported for edit pages that only change a few fields. */
export async function patchProductFields(
  token: string,
  id: string,
  body: Partial<Omit<Product, 'id'>>,
): Promise<Product> {
  return patchProduct(token, id, body);
}
