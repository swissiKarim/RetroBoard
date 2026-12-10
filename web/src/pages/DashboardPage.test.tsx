import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from './DashboardPage.js';

// Mock fetch globally
const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

beforeEach(() => {
  mockFetch.mockReset();
  // Default: return empty arrays for teams and retros
  mockFetch.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => [],
  });
});

describe('DashboardPage', () => {
  it('renders team-list with data-testid', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    // team-list should be in DOM immediately (even empty)
    expect(await screen.findByTestId('team-list')).toBeInTheDocument();
  });

  it('renders create-team-btn', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('create-team-btn')).toBeInTheDocument();
  });

  it('renders retro-list', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('retro-list')).toBeInTheDocument();
  });

  it('renders retro-nav', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('retro-nav')).toBeInTheDocument();
  });

  it('shows teams when fetched', async () => {
    mockFetch.mockImplementation((url: string) => {
      if (typeof url === 'string' && url.includes('/teams')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => [{ id: 'team-1', name: 'Alpha Team', ownerId: 'u1', role: 'FACILITATOR' }],
        });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => [] });
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('team-name-team-1')).toBeInTheDocument();
    expect(screen.getByText('Alpha Team')).toBeInTheDocument();
  });

  it('shows create-team modal when button clicked', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    const btn = await screen.findByTestId('create-team-btn');
    btn.click();
    expect(await screen.findByTestId('create-team-modal')).toBeInTheDocument();
  });

  it('shows no-teams message when list is empty', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('no-teams')).toBeInTheDocument();
  });

  it('shows language-switcher', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('language-switcher')).toBeInTheDocument();
  });
});
