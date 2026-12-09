import { useState, type FormEvent } from 'react';

interface RegisterPageProps {
  onRegister?: (email: string, password: string) => Promise<{ ok: boolean; status: number }>;
  onNavigateLogin?: () => void;
}

export function RegisterPage({ onRegister, onNavigateLogin }: RegisterPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!email) errs['email'] = 'Email is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs['email'] = 'Enter a valid email address.';
    if (!password) errs['password'] = 'Password is required.';
    else if (password.length < 8) errs['password'] = 'Password must be at least 8 characters.';
    if (!confirmPassword) errs['confirmPassword'] = 'Please confirm your password.';
    else if (password !== confirmPassword) errs['confirmPassword'] = 'Passwords do not match.';
    return errs;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    try {
      if (onRegister) {
        const result = await onRegister(email, password);
        if (!result.ok) {
          setErrors({ form: 'Registration failed. The email may already be in use.' });
        }
      }
    } catch {
      setErrors({ form: 'An unexpected error occurred. Please try again.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <h1>Create your RetroBoard account</h1>
      <form onSubmit={handleSubmit} noValidate aria-label="Registration form">
        {errors['form'] && (
          <div role="alert" data-testid="register-error" className="form-error">
            {errors['form']}
          </div>
        )}
        <div className="form-group">
          <label htmlFor="register-email">Email address</label>
          <input
            id="register-email"
            data-testid="register-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-required="true"
            aria-describedby={errors['email'] ? 'register-email-error' : undefined}
            aria-invalid={!!errors['email']}
          />
          {errors['email'] && (
            <span id="register-email-error" data-testid="register-email-error" className="field-error" role="alert">
              {errors['email']}
            </span>
          )}
        </div>
        <div className="form-group">
          <label htmlFor="register-password">Password</label>
          <input
            id="register-password"
            data-testid="register-password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-required="true"
            aria-describedby={errors['password'] ? 'register-password-error' : undefined}
            aria-invalid={!!errors['password']}
          />
          {errors['password'] && (
            <span id="register-password-error" data-testid="register-password-error" className="field-error" role="alert">
              {errors['password']}
            </span>
          )}
        </div>
        <div className="form-group">
          <label htmlFor="register-confirm-password">Confirm password</label>
          <input
            id="register-confirm-password"
            data-testid="register-confirm-password"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            aria-required="true"
            aria-describedby={errors['confirmPassword'] ? 'register-confirm-error' : undefined}
            aria-invalid={!!errors['confirmPassword']}
          />
          {errors['confirmPassword'] && (
            <span id="register-confirm-error" data-testid="register-confirm-error" className="field-error" role="alert">
              {errors['confirmPassword']}
            </span>
          )}
        </div>
        <button
          data-testid="register-submit"
          type="submit"
          disabled={loading}
          aria-busy={loading}
        >
          {loading ? 'Creating account…' : 'Create account'}
        </button>
        <p className="auth-link">
          Already have an account?{' '}
          <a
            href="/login"
            data-testid="register-login-link"
            onClick={(e) => {
              if (onNavigateLogin) {
                e.preventDefault();
                onNavigateLogin();
              }
            }}
          >
            Sign in
          </a>
        </p>
      </form>
    </main>
  );
}
