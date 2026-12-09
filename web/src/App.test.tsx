import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from './App.js';

describe('App', () => {
  it('renders the RetroBoard heading', () => {
    render(<App />);
    expect(screen.getByTestId('app-title')).toBeInTheDocument();
    expect(screen.getByTestId('app-title')).toHaveTextContent('RetroBoard');
  });

  it('renders the subtitle', () => {
    render(<App />);
    expect(screen.getByText('Sprint retrospectives made simple.')).toBeInTheDocument();
  });
});
