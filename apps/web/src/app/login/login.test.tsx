import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from '@/app/login/page';
import { ApiCallError } from '@/lib/api';

const push = vi.fn();
const replace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace, prefetch: vi.fn() }),
}));

const loginMock = vi.fn();

vi.mock('@/lib/session', () => ({
  useSession: () => ({
    token: null,
    user: null,
    isLoading: false,
    login: loginMock,
    logout: vi.fn(),
    handleUnauthorized: vi.fn(),
  }),
  SessionProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describe('LoginPage', () => {
  beforeEach(() => {
    push.mockClear();
    replace.mockClear();
    loginMock.mockReset();
  });

  it('renders username, password and demo credentials', () => {
    render(<LoginPage />);

    expect(screen.getByTestId('username-input')).toBeInTheDocument();
    expect(screen.getByTestId('password-input')).toBeInTheDocument();
    expect(screen.getByTestId('login-submit')).toBeInTheDocument();
    expect(screen.getByText(/admin@prueba\.local/)).toBeInTheDocument();
    expect(screen.getByText(/manager@prueba\.local/)).toBeInTheDocument();
  });

  it('submits credentials and redirects to the catalog on success', async () => {
    loginMock.mockResolvedValue(undefined);
    const user = userEvent.setup();

    render(<LoginPage />);
    await user.type(screen.getByTestId('username-input'), 'admin@prueba.local');
    await user.type(screen.getByTestId('password-input'), 'Admin123!');
    await user.click(screen.getByTestId('login-submit'));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith('admin@prueba.local', 'Admin123!');
      expect(replace).toHaveBeenCalledWith('/');
    });
  });

  it('shows the API error message when login fails', async () => {
    loginMock.mockRejectedValue(
      new ApiCallError(401, 'Usuario no encontrado', undefined, '/auth/login'),
    );
    const user = userEvent.setup();

    render(<LoginPage />);
    await user.type(screen.getByTestId('username-input'), 'ghost@x');
    await user.type(screen.getByTestId('password-input'), 'nope');
    await user.click(screen.getByTestId('login-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('login-error')).toHaveTextContent('Usuario no encontrado');
    });
    expect(replace).not.toHaveBeenCalled();
  });

  it('shows a generic message for non-ApiCallError failures', async () => {
    loginMock.mockRejectedValue(new Error('network down'));
    const user = userEvent.setup();

    render(<LoginPage />);
    await user.type(screen.getByTestId('username-input'), 'admin@prueba.local');
    await user.type(screen.getByTestId('password-input'), 'Admin123!');
    await user.click(screen.getByTestId('login-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('login-error')).toHaveTextContent('Login failed');
    });
  });
});
