import './i18n/config.js';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LoginPage } from './pages/LoginPage.js';
import { RegisterPage } from './pages/RegisterPage.js';
import { LanguageSwitcher } from './components/LanguageSwitcher.js';

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api';

function LoginRoute() {
  const navigate = useNavigate();

  async function handleLogin(email: string, password: string) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });
    if (res.ok) {
      navigate('/dashboard');
    }
    return { ok: res.ok, status: res.status };
  }

  return <LoginPage onLogin={handleLogin} onNavigateRegister={() => navigate('/register')} />;
}

function RegisterRoute() {
  const navigate = useNavigate();

  async function handleRegister(email: string, password: string) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });
    if (res.ok) {
      navigate('/login');
    }
    return { ok: res.ok, status: res.status };
  }

  return <RegisterPage onRegister={handleRegister} onNavigateLogin={() => navigate('/login')} />;
}

function Dashboard() {
  const { t } = useTranslation();
  return (
    <main>
      <LanguageSwitcher />
      <h1 data-testid="app-title">{t('dashboard.title')}</h1>
      <p>{t('dashboard.subtitle')}</p>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/register" element={<RegisterRoute />} />
        <Route path="/dashboard" element={<Dashboard />} />
      </Routes>
    </BrowserRouter>
  );
}
