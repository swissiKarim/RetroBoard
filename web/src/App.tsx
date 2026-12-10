import './i18n/config.js';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { LoginPage } from './pages/LoginPage.js';
import { RegisterPage } from './pages/RegisterPage.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { RetroPage } from './pages/RetroPage.js';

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

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/register" element={<RegisterRoute />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/retros/:id" element={<RetroPage />} />
      </Routes>
    </BrowserRouter>
  );
}
