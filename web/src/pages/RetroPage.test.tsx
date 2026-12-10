import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RetroPage } from './RetroPage.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

// Mock EventSource
class MockEventSource {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  close() {}
}
vi.stubGlobal('EventSource', MockEventSource);

const mockRetro = {
  id: 'retro-1',
  title: 'Test Retro',
  template: 'START_STOP_CONTINUE',
  phase: 'COLLECT',
  teamId: 'team-1',
  facilitatorId: 'user-1',
};

beforeEach(() => {
  mockFetch.mockReset();
  mockFetch.mockImplementation((url: string) => {
    if (typeof url === 'string' && url.includes('/protected')) {
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, userId: 'user-1' }) });
    }
    if (typeof url === 'string' && url.includes('/retros/retro-1/cards')) {
      return Promise.resolve({ ok: true, status: 200, json: async () => [] });
    }
    if (typeof url === 'string' && url.includes('/retros/retro-1')) {
      return Promise.resolve({ ok: true, status: 200, json: async () => mockRetro });
    }
    return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
  });
});

function renderRetroPage(retroId = 'retro-1') {
  return render(
    <MemoryRouter initialEntries={[`/retros/${retroId}`]}>
      <Routes>
        <Route path="/retros/:id" element={<RetroPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RetroPage', () => {
  it('renders phase-indicator after loading', async () => {
    renderRetroPage();
    expect(await screen.findByTestId('phase-indicator')).toBeInTheDocument();
  });

  it('renders retro-nav', async () => {
    renderRetroPage();
    expect(await screen.findByTestId('retro-nav')).toBeInTheDocument();
  });

  it('renders card-list in COLLECT phase', async () => {
    renderRetroPage();
    expect(await screen.findByTestId('card-list')).toBeInTheDocument();
  });

  it('renders add-card-btn in COLLECT phase', async () => {
    renderRetroPage();
    expect(await screen.findByTestId('add-card-btn')).toBeInTheDocument();
  });

  it('renders next-phase-btn for facilitator', async () => {
    renderRetroPage();
    expect(await screen.findByTestId('next-phase-btn')).toBeInTheDocument();
  });

  it('shows phase name', async () => {
    renderRetroPage();
    const indicator = await screen.findByTestId('phase-indicator');
    expect(indicator).toHaveTextContent('Collect');
  });

  it('shows retro title in nav', async () => {
    renderRetroPage();
    expect(await screen.findByTestId('retro-title')).toHaveTextContent('Test Retro');
  });

  it('renders language-switcher', async () => {
    renderRetroPage();
    // retro-nav (with LanguageSwitcher inside) is present in both loading and loaded states
    await screen.findByTestId('retro-nav');
    expect(screen.getByTestId('language-switcher')).toBeInTheDocument();
  });

  it('does not render add-card-btn for non-COLLECT phase', async () => {
    mockFetch.mockImplementation((url: string) => {
      if (typeof url === 'string' && url.includes('/protected')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, userId: 'user-1' }) });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/cards')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1')) {
        return Promise.resolve({
          ok: true, status: 200,
          json: async () => ({ ...mockRetro, phase: 'GROUP' }),
        });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });

    renderRetroPage();
    // Wait for retro to load
    await screen.findByTestId('phase-indicator');
    expect(screen.queryByTestId('add-card-btn')).not.toBeInTheDocument();
  });
});
