import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ load: vi.fn(), options: vi.fn(), update: vi.fn(), deactivate: vi.fn(), activate: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('../services/route-api', async original => ({
  ...await original<typeof import('../services/route-api')>(),
  loadRoute: mocks.load, loadRouteOptions: mocks.options, updateRoute: mocks.update, deactivateRoute: mocks.deactivate, activateRoute: mocks.activate,
}));
vi.mock('./RouteMapPreview', () => ({ RouteMapPreview: () => <div aria-label="Route Map Preview">Map integration</div> }));
import { UpdateRouteView } from './UpdateRouteView';
import { RouteApiError, routeMessages } from '../services/route-api';
import type { RouteDto } from '../services/route-api';

const active: RouteDto & { concurrencyToken: string } = {
  id: 9, fromPoiId: 1, toPoiId: 2, fromPoiName: 'Museum', toPoiName: 'Beach', distanceKm: 2.5, estimatedDurationMinutes: 15,
  transportMode: 'Walking', routeNote: 'Old note', status: 'Active', createdAtUtc: '2026-11-13T00:00:00Z', requiresReview: false, concurrencyToken: 'T1',
};
const flagged = { ...active, status: 'Inactive' as const, requiresReview: true, reviewFlagReason: 'Endpoint point of interest deactivated.' };
const options = { pois: [{ id: 1, name: 'Museum', latitude: 16, longitude: 108 }, { id: 2, name: 'Beach', latitude: 16.1, longitude: 108.1 }, { id: 3, name: 'Park', latitude: 16.2, longitude: 108.2 }], transportModes: ['Walking', 'Motorbike'] };
const optionsWithoutBeach = { ...options, pois: options.pois.filter(poi => poi.id !== 2) };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.load.mockResolvedValue(active);
  mocks.options.mockResolvedValue(options);
});
async function open() {
  render(<UpdateRouteView routeId={9} />);
  await screen.findByRole('form', { name: 'Update Route' });
}
const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement | HTMLSelectElement).value;

describe('UC-55 update route screen', () => {
  it('pre-fills the current values and never renders an itinerary count', async () => {
    await open();
    expect(value('Origin Point of Interest')).toBe('1');
    expect(value('Destination Point of Interest')).toBe('2');
    expect(value('Distance (km)')).toBe('2.5');
    expect(value('Estimated Travel Time (minutes)')).toBe('15');
    expect(value('Transport Mode')).toBe('Walking');
    expect(value('Route Note (optional)')).toBe('Old note');
    expect(screen.queryByText(/active itineraries|itineraries (use|using)|\d+ itinerar/i)).toBeNull();
  });
  it('shows the review flag for an Inactive route and keeps its inactive endpoint selectable', async () => {
    mocks.load.mockResolvedValue(flagged);
    mocks.options.mockResolvedValue(optionsWithoutBeach);
    await open();
    expect(screen.getByText('Endpoint point of interest deactivated.')).toBeTruthy();
    expect(within(screen.getByLabelText('Destination Point of Interest')).getByRole('option', { name: 'Beach (inactive)' })).toBeTruthy();
    expect(value('Destination Point of Interest')).toBe('2');
    expect(screen.getByRole('button', { name: 'Activate Route' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Deactivate Route' })).toBeNull();
  });
  it('blocks save with MSG01 for a cleared required field and MSG143 for a non-positive number', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(screen.getByText(routeMessages.MSG01)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(screen.getByText(routeMessages.MSG143)).toBeTruthy();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('refuses to keep an Active route on an endpoint that is no longer Active and points to deactivation', async () => {
    mocks.options.mockResolvedValue(optionsWithoutBeach);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(screen.getAllByText(routeMessages.MSG141).length).toBeGreaterThan(0);
    expect(screen.getByText(/deactivate this route/i)).toBeTruthy();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('saves with the concurrency token, shows MSG140 and uses the new token next time', async () => {
    mocks.update.mockResolvedValueOnce({ ...active, distanceKm: 4.25, concurrencyToken: 'T2', messageCode: 'MSG140' });
    await open();
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '4.25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByText(routeMessages.MSG140)).toBeTruthy();
    expect(mocks.update).toHaveBeenCalledWith(9, { fromPoiId: 1, toPoiId: 2, distanceKm: 4.25, estimatedDurationMinutes: 15, transportMode: 'Walking', routeNote: 'Old note', concurrencyToken: 'T1' });
    expect(value('Distance (km)')).toBe('4.25');
    mocks.update.mockResolvedValueOnce({ ...active, concurrencyToken: 'T3', messageCode: 'MSG140' });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(2));
    expect(mocks.update.mock.calls[1][1].concurrencyToken).toBe('T2');
  });
  it('keeps the entered values and shows MSG127 when the save fails', async () => {
    mocks.update.mockRejectedValue(new RouteApiError(0, routeMessages.MSG127));
    await open();
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByText(routeMessages.MSG127)).toBeTruthy();
    expect(value('Distance (km)')).toBe('7');
  });
  it('offers a reload after a stale-version conflict and refetches the route', async () => {
    mocks.update.mockRejectedValue(new RouteApiError(409, 'This route was changed by someone else. Reload it and try again.', {}, 'Routes.StaleVersion'));
    await open();
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByText(/changed by someone else/)).toBeTruthy();
    mocks.load.mockResolvedValue({ ...active, distanceKm: 3.1, concurrencyToken: 'T9' });
    fireEvent.click(screen.getByRole('button', { name: 'Reload route' }));
    await waitFor(() => expect(value('Distance (km)')).toBe('3.1'));
    expect(mocks.load).toHaveBeenCalledTimes(2);
  });
  it('keeps the Reload button after a stale-version conflict even when the form is edited again', async () => {
    mocks.update.mockRejectedValue(new RouteApiError(409, 'This route was changed by someone else. Reload it and try again.', {}, 'Routes.StaleVersion'));
    await open();
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByRole('button', { name: 'Reload route' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '8' } });
    expect(screen.getByRole('button', { name: 'Reload route' })).toBeTruthy();
  });
  it.each([['activate', 'Routes.AlreadyActive', flagged], ['deactivate', 'Routes.AlreadyInactive', active]] as const)(
    'offers Reload when %s reports %s',
    async (action, errorCode, loaded) => {
      mocks.load.mockResolvedValue(loaded);
      const conflict = new RouteApiError(409, 'The route changed. Reload it to see its current status.', {}, errorCode);
      (action === 'activate' ? mocks.activate : mocks.deactivate).mockRejectedValue(conflict);
      await open();
      if (action === 'activate') fireEvent.click(screen.getByRole('button', { name: 'Activate Route' }));
      else {
        fireEvent.click(screen.getByRole('button', { name: 'Deactivate Route' }));
        await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Deactivate Route' })); });
      }
      expect(await screen.findByRole('button', { name: 'Reload route' })).toBeTruthy();
    },
  );
  it('does not show Saving on the Save button while a status change is in flight', async () => {
    mocks.load.mockResolvedValue(flagged);
    let finish: (route: RouteDto) => void = () => undefined;
    mocks.activate.mockReturnValue(new Promise<RouteDto>(resolve => { finish = resolve; }));
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Activate Route' }));
    await waitFor(() => expect(mocks.activate).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeTruthy();
    expect(screen.queryByText('Saving…')).toBeNull();
    await act(async () => { finish({ ...active, concurrencyToken: 'T2', messageCode: 'MSG140' } as RouteDto); });
  });
  it('replaces the retry loop with a Sign in link that returns to this route when loading is unauthorized', async () => {
    mocks.load.mockRejectedValue(new RouteApiError(401, routeMessages.MSG126));
    render(<UpdateRouteView routeId={9} />);
    const link = await screen.findByRole('link', { name: 'Sign in again' });
    expect(link.getAttribute('href')).toBe('/admin/login?returnUrl=%2Fadmin%2Froutes%2F9%2Fedit');
    expect(screen.queryByRole('button', { name: 'Retry loading' })).toBeNull();
  });
  it('clears stale field errors once a status change succeeds', async () => {
    mocks.options.mockResolvedValue(optionsWithoutBeach);
    mocks.deactivate.mockResolvedValue({ ...active, status: 'Inactive', concurrencyToken: 'T2', messageCode: 'MSG140' });
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(screen.getAllByText(routeMessages.MSG141).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate Route' }));
    await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Deactivate Route' })); });
    expect(await screen.findByText(routeMessages.MSG140)).toBeTruthy();
    expect(screen.queryAllByText(routeMessages.MSG141)).toHaveLength(0);
  });
  it('asks for confirmation before deactivating and sends nothing when cancelled', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate Route' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mocks.deactivate).not.toHaveBeenCalled();
  });
  it('deactivates after confirmation and switches the control to Activate Route', async () => {
    mocks.deactivate.mockResolvedValue({ ...active, status: 'Inactive', concurrencyToken: 'T2', messageCode: 'MSG140' });
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate Route' }));
    await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Deactivate Route' })); });
    expect(mocks.deactivate).toHaveBeenCalledWith(9, 'T1');
    expect(await screen.findByText(routeMessages.MSG140)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Activate Route' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('keeps the route Inactive and shows the error when activation is rejected with MSG141', async () => {
    mocks.load.mockResolvedValue(flagged);
    mocks.activate.mockRejectedValue(new RouteApiError(400, routeMessages.MSG141, {}, 'MSG141'));
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Activate Route' }));
    expect(await screen.findByText(routeMessages.MSG141)).toBeTruthy();
    expect(mocks.activate).toHaveBeenCalledWith(9, 'T1');
    expect(screen.getByRole('button', { name: 'Activate Route' })).toBeTruthy();
  });
  it('shows a not-found state with a way back when the route does not exist', async () => {
    mocks.load.mockRejectedValue(new RouteApiError(404, 'The route was not found.', {}, 'Routes.NotFound'));
    render(<UpdateRouteView routeId={9} />);
    expect(await screen.findByText('The route was not found.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Back to Routes List/ })).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'Update Route' })).toBeNull();
  });
  it('shows the load error with a retry', async () => {
    mocks.load.mockRejectedValueOnce(new RouteApiError(503, routeMessages.MSG127));
    render(<UpdateRouteView routeId={9} />);
    expect(await screen.findByText(routeMessages.MSG127)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading' }));
    expect(await screen.findByRole('form', { name: 'Update Route' })).toBeTruthy();
  });
  it('navigates back to the list on Cancel without saving', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mocks.push).toHaveBeenCalledWith('/admin/routes');
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('blocks Activate while the form holds unsaved edits so the screen never contradicts the request', async () => {
    mocks.load.mockResolvedValue(flagged);
    mocks.options.mockResolvedValue(optionsWithoutBeach);
    await open();
    fireEvent.change(screen.getByLabelText('Destination Point of Interest'), { target: { value: '3' } });
    const activate = screen.getByRole('button', { name: 'Activate Route' });
    expect(activate.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Save or discard your changes/)).toBeTruthy();
    fireEvent.click(activate);
    expect(mocks.activate).not.toHaveBeenCalled();
  });
  it('blocks Deactivate while the form holds unsaved edits and re-enables it once the form matches the saved route again', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '4' } });
    expect(screen.getByRole('button', { name: 'Deactivate Route' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Save or discard your changes/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '2.5' } });
    expect(screen.getByRole('button', { name: 'Deactivate Route' }).hasAttribute('disabled')).toBe(false);
    expect(screen.queryByText(/Save or discard your changes/)).toBeNull();
  });
  it('enables the status control again after the edits are saved', async () => {
    mocks.update.mockResolvedValueOnce({ ...active, distanceKm: 4, concurrencyToken: 'T2', messageCode: 'MSG140' });
    await open();
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByText(routeMessages.MSG140)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Deactivate Route' }).hasAttribute('disabled')).toBe(false);
  });
});
