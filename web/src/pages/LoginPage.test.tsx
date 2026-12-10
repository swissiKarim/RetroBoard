import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LoginPage } from './LoginPage.js';

describe('LoginPage', () => {
  it('renders email, password fields and submit button with data-testid', () => {
    render(<LoginPage />);
    expect(screen.getByTestId('login-email')).toBeInTheDocument();
    expect(screen.getByTestId('login-password')).toBeInTheDocument();
    expect(screen.getByTestId('login-submit')).toBeInTheDocument();
  });

  it('renders language-switcher', () => {
    render(<LoginPage />);
    expect(screen.getByTestId('language-switcher')).toBeInTheDocument();
  });

  it('fields are labelled and keyboard-accessible', () => {
    render(<LoginPage />);
    // EN translation keys: login.emailLabel = "Email address", login.passwordLabel = "Password"
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
  });

  it('calls onLogin with email and password on submit', async () => {
    const onLogin = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    render(<LoginPage onLogin={onLogin} />);
    fireEvent.change(screen.getByTestId('login-email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByTestId('login-password'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByTestId('login-submit'));
    await waitFor(() => expect(onLogin).toHaveBeenCalledWith('user@example.com', 'secret123'));
  });

  it('shows rate-limit error message on HTTP 429', async () => {
    const onLogin = vi.fn().mockResolvedValue({ ok: false, status: 429 });
    render(<LoginPage onLogin={onLogin} />);
    fireEvent.change(screen.getByTestId('login-email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByTestId('login-password'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByTestId('login-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('login-error')).toHaveTextContent(
        'Too many login attempts',
      ),
    );
  });

  it('shows generic error on failed login (non-429)', async () => {
    const onLogin = vi.fn().mockResolvedValue({ ok: false, status: 401 });
    render(<LoginPage onLogin={onLogin} />);
    fireEvent.change(screen.getByTestId('login-email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByTestId('login-password'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByTestId('login-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('login-error')).toHaveTextContent('Invalid email or password'),
    );
  });

  it('calls onNavigateRegister when register link is clicked', () => {
    const onNavigateRegister = vi.fn();
    render(<LoginPage onNavigateRegister={onNavigateRegister} />);
    fireEvent.click(screen.getByTestId('login-register-link'));
    expect(onNavigateRegister).toHaveBeenCalled();
  });
});
