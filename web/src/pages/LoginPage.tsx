import { useState, type FormEvent } from 'react';

interface LoginPageProps {
  onLogin?: (email: string, password: string) => Promise<{ ok: boolean; status: number }>;
  onNavigateRegister?: () => void;
}

export function LoginPage({ onLogin, onNavigateRegister }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (onLogin) {
        const result = await onLogin(email, password);
        if (!result.ok) {
          if (result.status === 429) {
            setError('Too many login attempts. Please wait a moment and try again.');
          } else {
            setError('Invalid email or password.');
          }
        }
      }
    } catch {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <h1>Sign in to RetroBoard</h1>
      <form onSubmit={handleSubmit} noValidate aria-label="Login form">
        {error && (
          <div role="alert" data-testid="login-error" className="form-error">
            {error}
          </div>
        )}
        <div className="form-group">
          <label htmlFor="login-email">Email address</label>
          <input
            id="login-email"
            data-testid="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-required="true"
          />
        </div>
        <div className="form-group">
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            data-testid="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-required="true"
          />
        </div>
        <button
          data-testid="login-submit"
          type="submit"
          disabled={loading}
          aria-busy={loading}
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="auth-link">
          Don&apos;t have an account?{' '}
          <a
            href="/register"
            data-testid="login-register-link"
            onClick={(e) => {
              if (onNavigateRegister) {
                e.preventDefault();
                onNavigateRegister();
              }
            }}
          >
            Register
          </a>
        </p>
      </form>
    </main>
  );
}
