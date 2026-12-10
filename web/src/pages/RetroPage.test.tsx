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

const mockVoteRetro = {
  ...mockRetro,
  phase: 'VOTE',
};

const mockGroup = {
  id: 'group-1',
  title: 'Things that went well',
  retroId: 'retro-1',
  voteCount: 2,
  userVoteIds: ['vote-1'],
  cards: [{ id: 'card-1', content: 'Great teamwork', column: 'START', retroId: 'retro-1' }],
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

  // ---------------------------------------------------------------------------
  // VOTE phase tests (US-17)
  // ---------------------------------------------------------------------------
  function mockVoteFetch(overrides?: { groups?: typeof mockGroup[] }) {
    const groups = overrides?.groups ?? [mockGroup];
    mockFetch.mockImplementation((url: string, opts?: RequestInit) => {
      if (typeof url === 'string' && url.includes('/protected')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, userId: 'user-1' }) });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/cards')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/groups')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => groups });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/votes') && opts?.method === 'POST') {
        return Promise.resolve({ ok: true, status: 201, json: async () => ({ id: 'vote-new', groupId: 'group-1', remaining: 3 }) });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/votes/') && opts?.method === 'DELETE') {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ id: 'vote-1', groupId: 'group-1', remaining: 4 }) });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => mockVoteRetro });
      }
      if (typeof url === 'string' && url.includes('/auth/csrf-token')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ csrfToken: 'test-token' }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });
  }

  it('VOTE phase shows remaining-votes counter (AC-1)', async () => {
    mockVoteFetch();
    renderRetroPage();
    expect(await screen.findByTestId('remaining-votes')).toBeInTheDocument();
  });

  it('VOTE phase shows vote-btn-plus (AC-1, AC-3)', async () => {
    mockVoteFetch();
    renderRetroPage();
    await screen.findByTestId('remaining-votes');
    expect(screen.getByTestId('vote-btn-plus')).toBeInTheDocument();
  });

  it('VOTE phase shows vote-btn-minus (AC-3)', async () => {
    mockVoteFetch();
    renderRetroPage();
    await screen.findByTestId('remaining-votes');
    expect(screen.getByTestId('vote-btn-minus')).toBeInTheDocument();
  });

  it('VOTE phase shows groups with their cards (AC-1)', async () => {
    mockVoteFetch();
    renderRetroPage();
    await screen.findByTestId('remaining-votes');
    expect(screen.getByTestId(`vote-group-${mockGroup.id}`)).toBeInTheDocument();
    expect(screen.getByTestId(`group-title-${mockGroup.id}`)).toHaveTextContent('Things that went well');
  });

  it('VOTE phase: clicking +Vote calls POST /votes and updates remaining (AC-2)', async () => {
    mockVoteFetch();
    renderRetroPage();
    await screen.findByTestId('remaining-votes');

    fireEvent.click(screen.getByTestId('vote-btn-plus'));

    await waitFor(() => {
      // remaining updated from API response (3)
      expect(screen.getByTestId('remaining-votes')).toHaveTextContent('3');
    });
  });

  it('VOTE phase: on HTTP 422 quota exceeded, vote-quota-msg appears (AC-2)', async () => {
    mockFetch.mockImplementation((url: string, opts?: RequestInit) => {
      if (typeof url === 'string' && url.includes('/protected')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, userId: 'user-1' }) });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/cards')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/groups')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => [mockGroup] });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/votes') && opts?.method === 'POST') {
        return Promise.resolve({ ok: false, status: 422, json: async () => ({ error: 'quota exceeded', remaining: 0 }) });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => mockVoteRetro });
      }
      if (typeof url === 'string' && url.includes('/auth/csrf-token')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ csrfToken: 'test-token' }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });

    renderRetroPage();
    await screen.findByTestId('remaining-votes');
    fireEvent.click(screen.getByTestId('vote-btn-plus'));

    await waitFor(() => {
      expect(screen.getByTestId('vote-quota-msg')).toBeInTheDocument();
    });
  });

  it('VOTE phase: clicking -Vote calls DELETE /votes and re-enables +Vote (AC-2)', async () => {
    // Start with quota exceeded group (userVoteIds=5, remaining=0)
    const exhaustedGroup = { ...mockGroup, userVoteIds: ['v1', 'v2', 'v3', 'v4', 'v5'], voteCount: 5 };
    mockFetch.mockImplementation((url: string, opts?: RequestInit) => {
      if (typeof url === 'string' && url.includes('/protected')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, userId: 'user-1' }) });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/cards')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/groups')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => [exhaustedGroup] });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1/votes/') && opts?.method === 'DELETE') {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ id: 'v5', groupId: 'group-1', remaining: 1 }) });
      }
      if (typeof url === 'string' && url.includes('/retros/retro-1')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => mockVoteRetro });
      }
      if (typeof url === 'string' && url.includes('/auth/csrf-token')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ csrfToken: 'test-token' }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });

    renderRetroPage();
    await screen.findByTestId('remaining-votes');

    // With 5 votes cast, quota is exceeded (computed from userVoteIds.length)
    await waitFor(() => {
      expect(screen.getByTestId('vote-quota-msg')).toBeInTheDocument();
    });

    // Click -Vote
    fireEvent.click(screen.getByTestId('vote-btn-minus'));

    // After retraction, remaining=1 → quota message gone, +Vote re-enabled
    await waitFor(() => {
      expect(screen.queryByTestId('vote-quota-msg')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('vote-btn-plus')).not.toBeDisabled();
  });
});
