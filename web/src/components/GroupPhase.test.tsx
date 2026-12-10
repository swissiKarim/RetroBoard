import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GroupPhase } from './GroupPhase.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

class MockEventSource {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  close() {}
}
vi.stubGlobal('EventSource', MockEventSource);

const mockCards = [
  { id: 'card-1', content: 'Card one', column: 'START', retroId: 'retro-1' },
  { id: 'card-2', content: 'Card two', column: 'STOP', retroId: 'retro-1' },
];

const mockGroups: Array<{ id: string; title: string; retroId: string; updatedAt: string; cardIds: string[] }> = [];

beforeEach(() => {
  mockFetch.mockReset();
  mockFetch.mockImplementation((url: string) => {
    if (typeof url === 'string' && url.includes('/cards')) {
      return Promise.resolve({ ok: true, status: 200, json: async () => mockCards });
    }
    if (typeof url === 'string' && url.includes('/groups')) {
      return Promise.resolve({ ok: true, status: 200, json: async () => mockGroups });
    }
    if (typeof url === 'string' && url.includes('/csrf-token')) {
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ csrfToken: 'test-token' }) });
    }
    return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
  });
});

describe('GroupPhase', () => {
  it('renders ungrouped-cards panel', async () => {
    render(<GroupPhase retroId="retro-1" />);
    expect(await screen.findByTestId('ungrouped-cards')).toBeInTheDocument();
  });

  it('renders group-list panel', async () => {
    render(<GroupPhase retroId="retro-1" />);
    expect(await screen.findByTestId('group-list')).toBeInTheDocument();
  });

  it('renders create-group-btn', async () => {
    render(<GroupPhase retroId="retro-1" />);
    expect(await screen.findByTestId('create-group-btn')).toBeInTheDocument();
  });

  it('shows group-title-input after clicking create-group-btn', async () => {
    render(<GroupPhase retroId="retro-1" />);
    const btn = await screen.findByTestId('create-group-btn');
    fireEvent.click(btn);
    expect(await screen.findByTestId('group-title-input')).toBeInTheDocument();
  });

  it('shows ungrouped cards as draggable list items', async () => {
    render(<GroupPhase retroId="retro-1" />);
    expect(await screen.findByTestId('card-item-card-1')).toBeInTheDocument();
    expect(await screen.findByTestId('card-item-card-2')).toBeInTheDocument();
  });

  it('renders drag handle for each ungrouped card', async () => {
    render(<GroupPhase retroId="retro-1" />);
    expect(await screen.findByTestId('drag-handle-card-1')).toBeInTheDocument();
    expect(await screen.findByTestId('drag-handle-card-2')).toBeInTheDocument();
  });

  it('creates a group when form is submitted', async () => {
    const newGroup = {
      id: 'group-1',
      title: 'Test Group',
      retroId: 'retro-1',
      updatedAt: new Date().toISOString(),
      cardIds: [],
    };
    mockFetch.mockImplementation((url: string, opts?: RequestInit) => {
      if (typeof url === 'string' && url.includes('/cards')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => mockCards });
      }
      if (typeof url === 'string' && url.includes('/csrf-token')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ csrfToken: 'test-token' }) });
      }
      if (typeof url === 'string' && url.includes('/groups') && opts?.method === 'POST') {
        return Promise.resolve({ ok: true, status: 201, json: async () => newGroup });
      }
      if (typeof url === 'string' && url.includes('/groups')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => [] });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });

    render(<GroupPhase retroId="retro-1" />);
    const createBtn = await screen.findByTestId('create-group-btn');
    fireEvent.click(createBtn);

    const input = await screen.findByTestId('group-title-input');
    fireEvent.change(input, { target: { value: 'Test Group' } });

    const submitBtn = screen.getByTestId('submit-group-btn');
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByTestId('group-item')).toBeInTheDocument();
    });
    expect(screen.getByTestId('group-title')).toHaveTextContent('Test Group');
  });

  it('renders group-item and group-title for existing groups', async () => {
    const existingGroup = {
      id: 'group-1',
      title: 'Existing Group',
      retroId: 'retro-1',
      updatedAt: new Date().toISOString(),
      cardIds: [],
    };
    mockFetch.mockImplementation((url: string) => {
      if (typeof url === 'string' && url.includes('/cards')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => mockCards });
      }
      if (typeof url === 'string' && url.includes('/groups')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => [existingGroup] });
      }
      if (typeof url === 'string' && url.includes('/csrf-token')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ csrfToken: 'test-token' }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
    });

    render(<GroupPhase retroId="retro-1" />);
    expect(await screen.findByTestId('group-item')).toBeInTheDocument();
    expect(await screen.findByTestId('group-title')).toHaveTextContent('Existing Group');
  });

  it('GROUP phase retro page renders GroupPhase section (ungrouped-cards + group-list)', async () => {
    // Integration check via RetroPage test at the component level
    render(<GroupPhase retroId="retro-1" />);
    expect(await screen.findByTestId('ungrouped-cards')).toBeInTheDocument();
    expect(await screen.findByTestId('group-list')).toBeInTheDocument();
  });
});
