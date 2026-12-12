import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';

describe('App smoke test', () => {
  it('renders login page on /login', async () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getAllByText(/Batalha/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /entrar/i })).toBeDefined();
  });

  it('renders redirect or splash on /', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(container.innerHTML).not.toBe('');
  });
});
