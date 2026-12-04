import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductForm } from '@/components/product-form';

const categories = [
  {
    code: 'BEB',
    subCategories: [
      { code: 'BEB-AGU', categoryCode: 'BEB' },
      { code: 'BEB-ENE', categoryCode: 'BEB' },
    ],
  },
  {
    code: 'LAC',
    subCategories: [{ code: 'LAC-LEC', categoryCode: 'LAC' }],
  },
];

/** Mutable role so the same module mock can cover admin and manager. */
const sessionState = {
  role: 'admin' as 'admin' | 'manager',
  username: 'admin@prueba.local',
};

vi.mock('@/lib/session', () => ({
  useSession: () => ({
    token: 'test-token',
    user: {
      sub: sessionState.role === 'admin' ? '1' : '2',
      username: sessionState.username,
      role: sessionState.role,
    },
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    handleUnauthorized: vi.fn(),
  }),
  isAdmin: () => sessionState.role === 'admin',
}));

const fetchCategoriesMock = vi.fn();
const createProductMock = vi.fn();
const updateProductMock = vi.fn();

vi.mock('@/lib/api', () => ({
  ApiCallError: class ApiCallError extends Error {
    statusCode: number;
    details: unknown;
    path: string;
    constructor(statusCode: number, message: string, details?: unknown, path = '') {
      super(message);
      this.statusCode = statusCode;
      this.details = details;
      this.path = path;
    }
  },
  fetchCategories: (...args: unknown[]) => fetchCategoriesMock(...args),
  createProduct: (...args: unknown[]) => createProductMock(...args),
  updateProduct: (...args: unknown[]) => updateProductMock(...args),
  patchProduct: vi.fn(),
  fetchProduct: vi.fn(),
  isAdmin: () => sessionState.role === 'admin',
}));

describe('ProductForm', () => {
  beforeEach(() => {
    sessionState.role = 'admin';
    sessionState.username = 'admin@prueba.local';
    fetchCategoriesMock.mockReset();
    createProductMock.mockReset();
    updateProductMock.mockReset();
    fetchCategoriesMock.mockResolvedValue(categories);
    createProductMock.mockResolvedValue({ id: 'p1' });
    updateProductMock.mockResolvedValue({ id: 'p1' });
  });

  it('loads categories and keeps subcategories dependent on the selected category', async () => {
    render(<ProductForm mode="create" />);

    await waitFor(() => {
      expect(screen.getByTestId('category-select')).toBeInTheDocument();
    });

    const categorySelect = screen.getByTestId('category-select') as HTMLSelectElement;
    await waitFor(() => {
      expect(categorySelect.options.length).toBeGreaterThan(1);
    });

    const user = userEvent.setup();
    await user.selectOptions(categorySelect, 'LAC');

    const subSelect = screen.getByTestId('subcategory-select') as HTMLSelectElement;
    await waitFor(() => {
      expect(subSelect.value).toBe('LAC-LEC');
    });
    expect(Array.from(subSelect.options).map((option) => option.value)).toEqual(['LAC-LEC']);
  });

  it('shows an early duplicate UPC warning when the UPC is already known', async () => {
    const user = userEvent.setup();
    render(<ProductForm mode="create" knownUpcs={new Set(['123456789012'])} />);

    await waitFor(() => {
      expect(screen.getByTestId('upc-input')).toBeInTheDocument();
    });

    await user.type(screen.getByTestId('upc-input'), '123456789012');

    await waitFor(() => {
      expect(screen.getByTestId('duplicate-upc-warning')).toBeInTheDocument();
    });
    expect(screen.getByTestId('duplicate-upc-warning')).toHaveTextContent(/already exists/);
  });

  it('blocks submit with a field error when UPC is not 12 digits', async () => {
    const user = userEvent.setup();
    render(<ProductForm mode="create" />);

    await waitFor(() => {
      expect(screen.getByTestId('upc-input')).toBeInTheDocument();
    });

    await user.type(screen.getByTestId('upc-input'), '123');
    await user.type(screen.getByTestId('description-input'), 'Producto');
    await user.selectOptions(screen.getByTestId('category-select'), 'BEB');
    await user.click(screen.getByTestId('submit-product'));

    await waitFor(() => {
      expect(screen.getByTestId('upc-error')).toHaveTextContent(/12 digits/);
    });
    expect(createProductMock).not.toHaveBeenCalled();
  });

  it('creates a product when the form is valid', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<ProductForm mode="create" onSaved={onSaved} />);

    await waitFor(() => {
      expect(screen.getByTestId('upc-input')).toBeInTheDocument();
    });

    await user.type(screen.getByTestId('upc-input'), '000111222333');
    await user.type(screen.getByTestId('description-input'), 'Producto de prueba');
    await user.selectOptions(screen.getByTestId('category-select'), 'BEB');
    await user.selectOptions(screen.getByTestId('subcategory-select'), 'BEB-AGU');
    await user.click(screen.getByTestId('submit-product'));

    await waitFor(() => {
      expect(createProductMock).toHaveBeenCalledTimes(1);
      expect(onSaved).toHaveBeenCalled();
    });

    const body = createProductMock.mock.calls[0]?.[1] as { upcCode: string };
    expect(body.upcCode).toBe('000111222333');
  });

  it('shows a read-only message and disables submit for manager', async () => {
    sessionState.role = 'manager';
    sessionState.username = 'manager@prueba.local';

    render(<ProductForm mode="create" />);

    await waitFor(() => {
      expect(screen.getByTestId('role-guard-message')).toBeInTheDocument();
    });
    expect(screen.getByTestId('submit-product')).toBeDisabled();
    expect(screen.getByTestId('role-guard-message')).toHaveTextContent(/read-only/);
  });
});
