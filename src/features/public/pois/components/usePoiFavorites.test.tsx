import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePoiFavorites } from './usePoiFavorites';

const mocks = vi.hoisted(() => ({ push: vi.fn(), get: vi.fn(), set: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('../services/poiFavoriteApi', () => ({ getPoiFavoriteIds: mocks.get, setPoiFavorite: mocks.set }));

function Harness({ token, allSaved, onSaved }: { token?: string; allSaved?: boolean; onSaved?: (id: number, value: boolean) => void }) {
  const favorites = usePoiFavorites([1, 2], token, onSaved, allSaved);
  return <><button onClick={() => favorites.toggleFavorite(1)}>{String(favorites.isFavorite(1))}</button>
    {favorites.favoriteError && <p role="alert">{favorites.favoriteError}</p>}</>;
}

afterEach(cleanup);
beforeEach(() => { vi.resetAllMocks(); mocks.get.mockResolvedValue([]); });

describe('shared POI favorites', () => {
  it('routes guests to sign in', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button'));
    expect(mocks.push).toHaveBeenCalledWith('/sign-in');
    expect(mocks.set).not.toHaveBeenCalled();
  });
  it('preserves returnUrl when guests toggle favorite on /pois', () => {
    window.history.replaceState({}, '', '/pois?city=H%E1%BB%99i+An');
    try {
      render(<Harness />);
      fireEvent.click(screen.getByRole('button'));
      expect(mocks.push).toHaveBeenCalledWith('/sign-in?returnUrl=%2Fpois%3Fcity%3DH%25E1%25BB%2599i%2BAn');
    } finally {
      window.history.replaceState({}, '', '/');
    }
  });
  it('renders saved rows without a batch request and reports a successful removal', async () => {
    const onSaved = vi.fn();
    mocks.set.mockResolvedValue({ isFavorite: false });
    render(<Harness token="token" allSaved onSaved={onSaved} />);
    expect(screen.getByRole('button').textContent).toBe('true');
    expect(mocks.get).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(1, false));
  });
  it('rolls back a failed optimistic save', async () => {
    let reject!: (error: Error) => void;
    mocks.set.mockReturnValue(new Promise((_, fail) => { reject = fail; }));
    render(<Harness token="token" />);
    await waitFor(() => expect(mocks.get).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('button').textContent).toBe('true');
    reject(new Error('failed'));
    await waitFor(() => expect(screen.getByRole('button').textContent).toBe('false'));
    expect(screen.getByRole('alert')).toBeTruthy();
  });
});
