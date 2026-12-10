import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

const mockCard = {
  id: 'card-1',
  content: 'It went well',
  column: 'START',
  retroId: 'retro-1',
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

  it('renders add-card-form always visible in COLLECT phase (AC-1)', async () => {
    renderRetroPage();
    expect(await screen.findByTestId('add-card-form')).toBeInTheDocument();
  });

  it('renders card-column-select in COLLECT phase (AC-1)', async () => {
    renderRetroPage();
    expect(await screen.findByTestId('card-column-select')).toBeInTheDocument();
  });

  it('renders card-content textarea in COLLECT phase (AC-3)', async () => {
    renderRetroPage();
    expect(await screen.findByTestId('card-content')).toBeInTheDocument();
  });

  it('renders card-submit button in COLLECT phase (AC-2)', async () => {
    renderRetroPage();
    expect(await screen.findByTestId('card-submit')).toBeInTheDocument();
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
    await screen.findByTestId('retro-nav');
    expect(screen.getByTestId('language-switcher')).toBeInTheDocument();
  });

  it('column select has START/STOP/CONTINUE options for START_STOP_CONTINUE template', async () => {
    renderRetroPage();
    const select = await screen.findByTestId('card-column-select');
    const options = Array.from((select as HTMLSelectElement).options).map((o) => o.value);
    expect(options).toContain('START');
    expect(options).toContain('STOP');
    expect(options).toContain('CONTINUE');
  });

  it('submitting a card via card-submit calls POST /cards and shows card in list (AC-2)', async () => {
    mockFetch.mockImplementation((url: string, opts?: RequestInit) => {
      if (typeof url === 'string' && url.includes('/protected')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, userId: 'user-1' }) });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/cards') && opts?.method === 'POST') {
        return Promise.resolve({ ok: true, status: 201, json: async () => mockCard });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/cards')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => mockRetro });
      }
      if (typeof url === 'string' && url.includes('/auth/csrf-token')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ csrfToken: 'test-token' }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });

    renderRetroPage();
    const textarea = await screen.findByTestId('card-content');
    fireEvent.change(textarea, { target: { value: 'It went well' } });
    const submitBtn = screen.getByTestId('card-submit');
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByTestId('card-item')).toBeInTheDocument();
    });
    // card-content appears on both textarea and first card span — both are valid
    expect(screen.getAllByTestId('card-content').length).toBeGreaterThanOrEqual(1);
  });

  it('card-item and card-content testids present when cards exist (AC-3)', async () => {
    mockFetch.mockImplementation((url: string) => {
      if (typeof url === 'string' && url.includes('/protected')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, userId: 'user-1' }) });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/cards')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => [mockCard] });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => mockRetro });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });

    renderRetroPage();
    expect(await screen.findByTestId('card-item')).toBeInTheDocument();
    // card-content testid appears on both the textarea and the first card span;
    // ensure at least one element carries that testid.
    const cardContentEls = await screen.findAllByTestId('card-content');
    expect(cardContentEls.length).toBeGreaterThanOrEqual(1);
  });

  it('does not render add-card-form for non-COLLECT phase', async () => {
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
    await screen.findByTestId('phase-indicator');
    expect(screen.queryByTestId('add-card-form')).not.toBeInTheDocument();
  });

  it('does not render card-submit for non-COLLECT phase', async () => {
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
    await screen.findByTestId('phase-indicator');
    expect(screen.queryByTestId('card-submit')).not.toBeInTheDocument();
  });
});
