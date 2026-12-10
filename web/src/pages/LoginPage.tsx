import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '../components/LanguageSwitcher.js';

interface LoginPageProps {
  onLogin?: (email: string, password: string) => Promise<{ ok: boolean; status: number }>;
  onNavigateRegister?: () => void;
}

export function LoginPage({ onLogin, onNavigateRegister }: LoginPageProps) {
  const { t } = useTranslation();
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
            setError(t('login.errorRateLimit'));
          } else {
            setError(t('login.errorInvalid'));
          }
        }
      }
    } catch {
      setError(t('login.errorUnexpected'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <LanguageSwitcher />
      <h1>{t('login.title')}</h1>
      <form onSubmit={handleSubmit} noValidate aria-label={t('login.formLabel')}>
        {error && (
          <div role="alert" data-testid="login-error" className="form-error">
            {error}
          </div>
        )}
        <div className="form-group">
          <label htmlFor="login-email">{t('login.emailLabel')}</label>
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
          <label htmlFor="login-password">{t('login.passwordLabel')}</label>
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
          {loading ? t('login.submitting') : t('login.submitButton')}
        </button>
        <p className="auth-link">
          {t('login.noAccount')}{' '}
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
            {t('login.registerLink')}
          </a>
        </p>
      </form>
    </main>
  );
}
