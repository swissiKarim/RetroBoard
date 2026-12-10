import { useState } from 'react';

type Theme = 'Light' | 'Dark';

export function DashboardPage() {
  const [theme, setTheme] = useState<Theme>('Light');

  return (
    <main>
      <h1 data-testid="app-title">RetroBoard</h1>
      <p>Sprint retrospectives made simple.</p>

      <div>
        <button data-testid="theme-light" onClick={() => setTheme('Light')}>
          Light
        </button>
        <button data-testid="theme-dark" onClick={() => setTheme('Dark')}>
          Dark
        </button>
        <span data-testid="theme-status">Theme: {theme}</span>
      </div>
    </main>
  );
}
