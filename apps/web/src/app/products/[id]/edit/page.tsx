'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ProductForm } from '@/components/product-form';
import { Protected } from '@/components/protected';
import { useSession } from '@/lib/session';

function EditProductContent({ productId }: { productId: string }) {
  const router = useRouter();
  const { token } = useSession();

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <Link
        href="/"
        className="mb-4 inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to catalog
      </Link>
      <h1 className="mb-4 text-lg font-semibold text-slate-900">Edit product</h1>
      <ProductForm
        mode="edit"
        productId={productId}
        knownUpcs={undefined}
        onSaved={() => router.push('/')}
        onBack={() => router.push('/')}
      />
      {!token && null}
    </main>
  );
}

export default function EditProductPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  return (
    <Protected>{id ? <EditProductContent productId={id} /> : <p>Missing product id</p>}</Protected>
  );
}
