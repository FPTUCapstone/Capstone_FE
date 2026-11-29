import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_POI_DETAIL_JSON } from './fixtures/admin-poi-detail.fixture';
import type { AdminPoiDetail } from './types/update-poi';

const { loadPoiDetailMock, loadCatalogueMock } = vi.hoisted(() => ({ loadPoiDetailMock: vi.fn(), loadCatalogueMock: vi.fn() }));

vi.mock('./services/update-poi-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/update-poi-api')>();
  return { ...actual, loadPoiDetail: loadPoiDetailMock };
});
vi.mock('@/features/admin/create-poi/services/poi-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/admin/create-poi/services/poi-api')>();
  return { ...actual, loadCatalogue: loadCatalogueMock };
});

import { UpdatePoiApiError } from './services/update-poi-api';
import { UpdatePoiPage } from './UpdatePoiPage';

const detail = (patch: Partial<AdminPoiDetail> = {}): AdminPoiDetail => ({ ...(JSON.parse(ADMIN_POI_DETAIL_JSON) as AdminPoiDetail), ...patch });
const catalogue = { categories: [{ id: 3, name: 'Beach' }, { id: 5, name: 'Museum' }], tags: [{ id: 1, name: 'Family' }, { id: 4, name: 'Sunset' }, { id: 9, name: 'Food' }] };

beforeEach(() => {
  vi.clearAllMocks();
  loadPoiDetailMock.mockResolvedValue(detail());
  loadCatalogueMock.mockResolvedValue(catalogue);
});

const ready = async (role: 'Staff' | 'Administrator' = 'Staff') => {
  render(<UpdatePoiPage poiId="42" role={role} />);
  await screen.findByDisplayValue('My Khe Beach');
};

describe('UpdatePoiPage load', () => {
  it('shows a loading state, then prefills the form from GET detail and catalogue names', async () => {
    render(<UpdatePoiPage poiId="42" role="Staff" />);
    expect(screen.getByRole('status').textContent).toMatch(/loading/i);
    await screen.findByDisplayValue('My Khe Beach');
    expect(loadPoiDetailMock).toHaveBeenCalledWith('42', expect.anything());
    expect((screen.getByLabelText(/^Category/) as HTMLSelectElement).value).toBe('3');
    expect(screen.getByDisplayValue('Vo Nguyen Giap, Da Nang')).toBeTruthy();
    expect(screen.getByDisplayValue('16.061234')).toBeTruthy();
    expect(screen.getByDisplayValue('108.247654')).toBeTruthy();
    expect(screen.getByDisplayValue('90')).toBeTruthy();
    // tag names come from the catalogue because GET only returns tagIds
    expect(screen.getByRole('button', { name: 'Remove Family' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove Sunset' })).toBeTruthy();
  });

  it('does not render the fake map picker; latitude/longitude inputs are the real source', async () => {
    await ready();
    expect(screen.queryByText(/drag pin/i)).toBeNull();
    expect((screen.getByLabelText(/Latitude/) as HTMLInputElement).disabled).toBe(false);
    expect((screen.getByLabelText(/Longitude/) as HTMLInputElement).disabled).toBe(false);
  });

  it.each(['Staff', 'Administrator'] as const)('is editable for %s', async (role) => {
    await ready(role);
    expect((screen.getByLabelText(/POI Name/) as HTMLInputElement).disabled).toBe(false);
    expect((screen.getByLabelText(/^Category/) as HTMLSelectElement).disabled).toBe(false);
  });

  it('disables only the category field when the POI has a provider link', async () => {
    loadPoiDetailMock.mockResolvedValue(detail({ commercialLinks: { hasProviderLink: true, commercialServiceCount: 0 } }));
    await ready();
    expect((screen.getByLabelText(/^Category/) as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText(/POI Name/) as HTMLInputElement).disabled).toBe(false);
    expect(screen.getByText(/category cannot be changed/i)).toBeTruthy();
  });

  it('disables category when there are commercial services', async () => {
    loadPoiDetailMock.mockResolvedValue(detail({ commercialLinks: { hasProviderLink: false, commercialServiceCount: 2 } }));
    await ready();
    expect((screen.getByLabelText(/^Category/) as HTMLSelectElement).disabled).toBe(true);
  });

  it('renders Inactive POIs read-only with a notice', async () => {
    loadPoiDetailMock.mockResolvedValue(detail({ status: 'Inactive' }));
    await ready('Administrator');
    expect(screen.getByRole('status', { name: /read-only/i })).toBeTruthy();
    for (const control of [
      screen.getByLabelText(/POI Name/) as HTMLInputElement,
      screen.getByLabelText(/^Category/) as HTMLSelectElement,
      screen.getByLabelText(/Latitude/) as HTMLInputElement,
    ]) {
      expect(control.disabled).toBe(true);
    }
    expect(screen.queryByRole('button', { name: /deactivate/i })).toBeNull();
  });

  it('shows the reference area from GET references', async () => {
    await ready();
    const area = screen.getByRole('region', { name: /current references/i });
    expect(within(area).getByText(/Active itineraries/).textContent).toContain('Active itineraries: 3');
    expect(within(area).getByText(/Active routes/).textContent).toContain('Active routes: 1');
    expect(within(area).getByText(/Open bookings/).textContent).toContain('Open bookings: 0');
  });

  it('offers Deactivate only to Administrators on Active POIs', async () => {
    await ready('Administrator');
    expect(screen.getByRole('button', { name: /deactivate/i })).toBeTruthy();
  });

  it('hides Deactivate from Staff', async () => {
    await ready('Staff');
    expect(screen.queryByRole('button', { name: /deactivate/i })).toBeNull();
  });
});

describe('UpdatePoiPage load failures', () => {
  const failWith = async (error: unknown) => {
    loadPoiDetailMock.mockRejectedValue(error);
    render(<UpdatePoiPage poiId="42" role="Staff" />);
    return screen.findByRole('alert');
  };

  it('401 asks to sign in again', async () => {
    const alert = await failWith(new UpdatePoiApiError('unauthenticated', 401));
    expect(within(alert).getByRole('link', { name: /sign in/i })).toBeTruthy();
  });

  it('403 shows the permission message and no form', async () => {
    const alert = await failWith(new UpdatePoiApiError('forbidden', 403));
    expect(alert.textContent).toMatch(/permission/i);
    expect(screen.queryByLabelText(/POI Name/)).toBeNull();
  });

  it('404 says the POI no longer exists and links back to the catalogue', async () => {
    const alert = await failWith(new UpdatePoiApiError('poiNotFound', 404));
    expect(alert.textContent).toMatch(/no longer exists/i);
    expect(screen.getByRole('link', { name: /back to catalog/i }).getAttribute('href')).toBe('/admin/catalogue/points-of-interest');
  });

  it('503 offers retry which reloads', async () => {
    const alert = await failWith(new UpdatePoiApiError('unavailable', 503));
    expect(alert.textContent).toMatch(/temporarily unable/i);
    loadPoiDetailMock.mockResolvedValue(detail());
    fireEvent.click(within(alert).getByRole('button', { name: /retry/i }));
    await screen.findByDisplayValue('My Khe Beach');
  });

  it('catalogue failure blocks editing instead of showing an empty category list', async () => {
    loadCatalogueMock.mockRejectedValue(new Error('down'));
    render(<UpdatePoiPage poiId="42" role="Staff" />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/catalogue/i);
    await waitFor(() => expect(screen.queryByLabelText(/POI Name/)).toBeNull());
  });
});
