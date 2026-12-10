import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RegisterPage } from './RegisterPage.js';

describe('RegisterPage', () => {
  it('renders email, password, confirm-password fields and submit button with data-testid', () => {
    render(<RegisterPage />);
    expect(screen.getByTestId('register-email')).toBeInTheDocument();
    expect(screen.getByTestId('register-password')).toBeInTheDocument();
    expect(screen.getByTestId('register-confirm-password')).toBeInTheDocument();
    expect(screen.getByTestId('register-submit')).toBeInTheDocument();
  });

  it('renders language-switcher', () => {
    render(<RegisterPage />);
    expect(screen.getByTestId('language-switcher')).toBeInTheDocument();
  });

  it('fields are labelled and keyboard-accessible', () => {
    render(<RegisterPage />);
    // EN translation keys
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm password')).toBeInTheDocument();
  });

  it('shows inline validation error when email is empty', async () => {
    render(<RegisterPage />);
    fireEvent.click(screen.getByTestId('register-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('register-email-error')).toHaveTextContent('Email is required'),
    );
  });

  it('shows inline validation error when password is too short', async () => {
    render(<RegisterPage />);
    fireEvent.change(screen.getByTestId('register-email'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByTestId('register-password'), { target: { value: 'short' } });
    fireEvent.change(screen.getByTestId('register-confirm-password'), { target: { value: 'short' } });
    fireEvent.click(screen.getByTestId('register-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('register-password-error')).toHaveTextContent('at least 8 characters'),
    );
  });

  it('shows inline validation error when passwords do not match', async () => {
    render(<RegisterPage />);
    fireEvent.change(screen.getByTestId('register-email'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByTestId('register-password'), { target: { value: 'password123' } });
    fireEvent.change(screen.getByTestId('register-confirm-password'), { target: { value: 'different1' } });
    fireEvent.click(screen.getByTestId('register-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('register-confirm-error')).toHaveTextContent('do not match'),
    );
  });

  it('calls onRegister with email and password on valid submit', async () => {
    const onRegister = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    render(<RegisterPage onRegister={onRegister} />);
    fireEvent.change(screen.getByTestId('register-email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByTestId('register-password'), { target: { value: 'password123' } });
    fireEvent.change(screen.getByTestId('register-confirm-password'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByTestId('register-submit'));
    await waitFor(() =>
      expect(onRegister).toHaveBeenCalledWith('user@example.com', 'password123'),
    );
  });

  it('shows error when registration API fails', async () => {
    const onRegister = vi.fn().mockResolvedValue({ ok: false, status: 409 });
    render(<RegisterPage onRegister={onRegister} />);
    fireEvent.change(screen.getByTestId('register-email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByTestId('register-password'), { target: { value: 'password123' } });
    fireEvent.change(screen.getByTestId('register-confirm-password'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByTestId('register-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('register-error')).toHaveTextContent('Registration failed'),
    );
  });

  it('calls onNavigateLogin when sign in link is clicked', () => {
    const onNavigateLogin = vi.fn();
    render(<RegisterPage onNavigateLogin={onNavigateLogin} />);
    fireEvent.click(screen.getByTestId('register-login-link'));
    expect(onNavigateLogin).toHaveBeenCalled();
  });
});
