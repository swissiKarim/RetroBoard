import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DashboardPage } from './DashboardPage.js';

describe('DashboardPage theme toggle', () => {
  it('renders theme-light and theme-dark buttons', () => {
    render(<DashboardPage />);
    expect(screen.getByTestId('theme-light')).toBeInTheDocument();
    expect(screen.getByTestId('theme-dark')).toBeInTheDocument();
  });

  it('shows "Theme: Light" initially', () => {
    render(<DashboardPage />);
    expect(screen.getByTestId('theme-status').textContent).toBe('Theme: Light');
  });

  it('switches to "Theme: Dark" when theme-dark is clicked', () => {
    render(<DashboardPage />);
    fireEvent.click(screen.getByTestId('theme-dark'));
    expect(screen.getByTestId('theme-status').textContent).toBe('Theme: Dark');
  });

  it('switches back to "Theme: Light" when theme-light is clicked after dark', () => {
    render(<DashboardPage />);
    fireEvent.click(screen.getByTestId('theme-dark'));
    fireEvent.click(screen.getByTestId('theme-light'));
    expect(screen.getByTestId('theme-status').textContent).toBe('Theme: Light');
  });
});
