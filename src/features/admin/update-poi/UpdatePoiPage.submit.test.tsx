import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_POI_DETAIL_JSON, UPDATED_AT_VERBATIM } from './fixtures/admin-poi-detail.fixture';
import type { AdminPoiDetail, UpdatePoiResult } from './types/update-poi';

const { loadPoiDetailMock, submitPoiUpdateMock, loadCatalogueMock } = vi.hoisted(() => ({
  loadPoiDetailMock: vi.fn(),
  submitPoiUpdateMock: vi.fn(),
  loadCatalogueMock: vi.fn(),
}));

vi.mock('./services/update-poi-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/update-poi-api')>();
  return { ...actual, loadPoiDetail: loadPoiDetailMock, submitPoiUpdate: submitPoiUpdateMock };
});
vi.mock('@/features/admin/create-poi/services/poi-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/admin/create-poi/services/poi-api')>();
  return { ...actual, loadCatalogue: loadCatalogueMock };
});

import { UpdatePoiApiError } from './services/update-poi-api';
import { UpdatePoiPage } from './UpdatePoiPage';

const NEXT_UPDATED_AT = '2026-11-29T10:20:30.7654321+00:00';
const detail = (patch: Partial<AdminPoiDetail> = {}): AdminPoiDetail => ({
  ...(JSON.parse(ADMIN_POI_DETAIL_JSON) as AdminPoiDetail),
  ...patch,
});
const catalogue = {
  categories: [{ id: 3, name: 'Beach' }, { id: 5, name: 'Museum' }],
  tags: [{ id: 1, name: 'Family' }, { id: 4, name: 'Sunset' }, { id: 9, name: 'Food' }],
};

beforeEach(() => {
  vi.clearAllMocks();
  loadPoiDetailMock.mockResolvedValue(detail());
  loadCatalogueMock.mockResolvedValue(catalogue);
});

async function openReady(role: 'Staff' | 'Administrator' = 'Staff') {
  render(<UpdatePoiPage poiId="42" role={role} />);
  await screen.findByDisplayValue('My Khe Beach');
}

function clickSave() {
  fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
}

describe('UpdatePoiPage submit flow', () => {
  it('submits full PUT with verbatim updatedAtUtc, shows MSG192, and updates updatedAtUtc + references for subsequent saves', async () => {
    const updatedPoi = detail({
      name: 'My Khe Beach Updated',
      updatedAtUtc: NEXT_UPDATED_AT,
      references: {
        activeItinerariesCount: 5,
        activeRoutesCount: 2,
        openCommercialBookingsCount: 1,
        hasActiveReferences: true,
        referenceSnapshotToken: 'AFTER_SAVE_TOKEN',
      },
    });
    const firstResult: UpdatePoiResult = {
      messageCode: 'MSG192',
      message: 'Point of interest updated successfully.',
      changedFields: ['name'],
      poi: updatedPoi,
    };
    submitPoiUpdateMock.mockResolvedValueOnce(firstResult).mockResolvedValueOnce({
      ...firstResult,
      changedFields: [],
    });

    await openReady();
    fireEvent.change(screen.getByLabelText(/POI Name/), { target: { value: 'My Khe Beach Updated' } });
    clickSave();

    await waitFor(() => expect(submitPoiUpdateMock).toHaveBeenCalledTimes(1));
    expect(submitPoiUpdateMock.mock.calls[0][0]).toBe('42');
    expect(submitPoiUpdateMock.mock.calls[0][1]).toMatchObject({
      name: 'My Khe Beach Updated',
      expectedUpdatedAtUtc: UPDATED_AT_VERBATIM,
      confirmDuplicate: false,
      referenceSnapshotToken: null,
    });

    expect((await screen.findByRole('status')).textContent).toContain('Point of interest updated successfully.');
    const area = screen.getByRole('region', { name: /current references/i });
    expect(within(area).getByText(/Active itineraries/).textContent).toContain('Active itineraries: 5');

    // Second save must use the NEW updatedAtUtc from the first response
    clickSave();
    await waitFor(() => expect(submitPoiUpdateMock).toHaveBeenCalledTimes(2));
    expect(submitPoiUpdateMock.mock.calls[1][1].expectedUpdatedAtUtc).toBe(NEXT_UPDATED_AT);
    expect((await screen.findByRole('status')).textContent).toMatch(/no changes/i);
  });

  it('blocks invalid form client-side (blank required field / out-of-range coordinate) without calling PUT', async () => {
    await openReady();
    fireEvent.change(screen.getByLabelText(/POI Name/), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText(/Latitude/), { target: { value: '95' } });
    clickSave();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBeTruthy();
    expect(submitPoiUpdateMock).not.toHaveBeenCalled();
  });

  it('maps 400 validation errors case-insensitively onto form fields', async () => {
    const err = new UpdatePoiApiError('validation', 400);
    err.errors = { Name: ['Name is required.'], 'OpeningHours[0].DayOfWeek': ['Day invalid.'], 'TagIds[0]': ['Bad tag.'] };
    submitPoiUpdateMock.mockRejectedValueOnce(err);

    await openReady();
    clickSave();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Name is required.');
    expect(alert.textContent).toContain('Day invalid.');
    expect(alert.textContent).toContain('Bad tag.');
    expect(screen.getByLabelText(/POI Name/).getAttribute('aria-invalid')).toBe('true');
  });

  it('handles 401 on PUT by prompting sign in', async () => {
    submitPoiUpdateMock.mockRejectedValueOnce(new UpdatePoiApiError('unauthenticated', 401));
    await openReady();
    clickSave();

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('link', { name: /sign in/i })).toBeTruthy();
  });

  it('handles 403 on PUT using MSG126 permission message', async () => {
    submitPoiUpdateMock.mockRejectedValueOnce(new UpdatePoiApiError('forbidden', 403));
    await openReady();
    clickSave();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('You do not have permission to access this function.');
  });

  it('handles 404 Poi.ReferenceNotFound by offering catalogue reload while keeping user draft', async () => {
    submitPoiUpdateMock.mockRejectedValueOnce(new UpdatePoiApiError('referenceNotFound', 404));
    await openReady();
    fireEvent.change(screen.getByLabelText(/POI Name/), { target: { value: 'Draft Name Kept' } });
    clickSave();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/catalogue/i);
    loadCatalogueMock.mockResolvedValueOnce({
      categories: [{ id: 3, name: 'Beach' }, { id: 8, name: 'Park' }],
      tags: catalogue.tags,
    });
    fireEvent.click(within(alert).getByRole('button', { name: /reload catalogue/i }));
    await waitFor(() => expect(loadCatalogueMock).toHaveBeenCalledTimes(2));
    expect((screen.getByLabelText(/POI Name/) as HTMLInputElement).value).toBe('Draft Name Kept');
  });

  it('handles 409 Poi.Inactive on PUT by switching to read-only mode and hiding Save', async () => {
    submitPoiUpdateMock.mockRejectedValueOnce(new UpdatePoiApiError('inactive', 409));
    await openReady('Administrator');
    clickSave();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/inactive/i);
    expect((screen.getByLabelText(/POI Name/) as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /save changes/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /deactivate/i })).toBeNull();
  });

  it('handles 409 Poi.CategoryChangeBlocked by locking category select and showing alert', async () => {
    const err = new UpdatePoiApiError('categoryBlocked', 409);
    err.hasProviderLink = true;
    err.commercialServiceCount = 1;
    submitPoiUpdateMock.mockRejectedValueOnce(err);

    await openReady();
    fireEvent.change(screen.getByLabelText(/^Category/), { target: { value: '5' } });
    clickSave();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/category cannot be changed/i);
    const categorySelect = screen.getByLabelText(/^Category/) as HTMLSelectElement;
    expect(categorySelect.disabled).toBe(true);
    expect(categorySelect.value).toBe('3');
  });

  it('handles 409 Poi.StaleVersion by keeping user draft until user clicks Load latest version', async () => {
    submitPoiUpdateMock.mockRejectedValueOnce(new UpdatePoiApiError('stale', 409));
    await openReady();
    fireEvent.change(screen.getByLabelText(/POI Name/), { target: { value: 'My Unsaved Draft' } });
    clickSave();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/changed/i);
    // Draft is preserved before user chooses to reload
    expect((screen.getByLabelText(/POI Name/) as HTMLInputElement).value).toBe('My Unsaved Draft');

    loadPoiDetailMock.mockResolvedValueOnce(detail({ name: 'Server Latest Name', updatedAtUtc: NEXT_UPDATED_AT }));
    fireEvent.click(within(alert).getByRole('button', { name: /load latest version/i }));
    await screen.findByDisplayValue('Server Latest Name');
  });

  it('accumulates confirmations: Duplicate (cancel + confirm) -> MSG194 (cancel + confirm) -> repeated MSG194 with fresh token -> 200', async () => {
    const dupErr = new UpdatePoiApiError('duplicate', 409);
    dupErr.existingPoiId = 99;

    const refErr1 = new UpdatePoiApiError('referenceMismatch', 409);
    refErr1.references = {
      activeItinerariesCount: 3,
      activeRoutesCount: 1,
      openCommercialBookingsCount: 2,
      total: 6,
      referenceSnapshotToken: 'TOKEN_FROM_409_V1',
    };

    const refErr2 = new UpdatePoiApiError('referenceMismatch', 409);
    refErr2.references = {
      activeItinerariesCount: 4,
      activeRoutesCount: 2,
      openCommercialBookingsCount: 1,
      total: 7,
      referenceSnapshotToken: 'TOKEN_FROM_409_V2',
    };

    const okResult: UpdatePoiResult = {
      messageCode: 'MSG192',
      message: 'Point of interest updated successfully.',
      changedFields: ['latitude'],
      poi: detail({ latitude: 16.07, updatedAtUtc: NEXT_UPDATED_AT }),
    };

    submitPoiUpdateMock
      .mockRejectedValueOnce(dupErr)
      .mockRejectedValueOnce(refErr1)
      .mockRejectedValueOnce(refErr2)
      .mockResolvedValueOnce(okResult);

    await openReady();
    fireEvent.change(screen.getByLabelText(/Latitude/), { target: { value: '16.07' } });

    // 1. Initial submit -> 409 PossibleDuplicate
    clickSave();
    const dupDialog = await screen.findByRole('dialog');
    expect(dupDialog.textContent).toContain('#99');

    // Declining duplicate dialog sends nothing
    fireEvent.click(within(dupDialog).getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(submitPoiUpdateMock).toHaveBeenCalledTimes(1);

    // Retry submit -> 409 PossibleDuplicate again (mock queue: wait, we need duplicate again for retry? Let's test confirm directly on the next step!)
    // Actually let's re-queue dupErr at the front so cancelling truly exercises cancel without submitting
    submitPoiUpdateMock.mockReset();
    submitPoiUpdateMock
      .mockRejectedValueOnce(dupErr)
      .mockRejectedValueOnce(refErr1)
      .mockRejectedValueOnce(refErr2)
      .mockResolvedValueOnce(okResult);

    clickSave();
    const dupDialog2 = await screen.findByRole('dialog');
    fireEvent.click(within(dupDialog2).getByRole('button', { name: /confirm/i }));

    // 2. Resubmit carried confirmDuplicate=true, token=null -> gets 409 ReferenceMismatch (total 6, TOKEN_FROM_409_V1)
    const msg194Dialog1 = await screen.findByRole('dialog');
    expect(submitPoiUpdateMock).toHaveBeenCalledTimes(2);
    expect(submitPoiUpdateMock.mock.calls[1][1]).toMatchObject({
      confirmDuplicate: true,
      referenceSnapshotToken: null,
    });
    expect(msg194Dialog1.textContent).toContain('6');

    // Declining MSG194 dialog sends nothing (SRS 6.a1)
    fireEvent.click(within(msg194Dialog1).getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(submitPoiUpdateMock).toHaveBeenCalledTimes(2);

    // Re-submit after declining MSG194 (still has confirmDuplicate=true or starts fresh; let's trigger MSG194 directly)
    submitPoiUpdateMock.mockReset();
    submitPoiUpdateMock
      .mockRejectedValueOnce(refErr1)
      .mockRejectedValueOnce(refErr2)
      .mockResolvedValueOnce(okResult);

    clickSave();
    const msg194Dialog2 = await screen.findByRole('dialog');
    expect(msg194Dialog2.textContent).toContain('6');
    fireEvent.click(within(msg194Dialog2).getByRole('button', { name: /confirm/i }));

    // 3. Carries BOTH confirmDuplicate: true AND TOKEN_FROM_409_V1 -> gets second 409 ReferenceMismatch (total 7, TOKEN_FROM_409_V2)
    await waitFor(() => expect(submitPoiUpdateMock).toHaveBeenCalledTimes(2));
    expect(submitPoiUpdateMock.mock.calls[1][1]).toMatchObject({
      confirmDuplicate: true,
      referenceSnapshotToken: 'TOKEN_FROM_409_V1',
    });
    // Never uses GET's token
    expect(submitPoiUpdateMock.mock.calls[1][1].referenceSnapshotToken).not.toContain('9F2C');

    const msg194Dialog3 = await screen.findByRole('dialog');
    expect(msg194Dialog3.textContent).toContain('7');
    fireEvent.click(within(msg194Dialog3).getByRole('button', { name: /confirm/i }));

    // 4. Carries BOTH confirmDuplicate: true AND TOKEN_FROM_409_V2 -> 200 MSG192
    await waitFor(() => expect(submitPoiUpdateMock).toHaveBeenCalledTimes(3));
    expect(submitPoiUpdateMock.mock.calls[2][1]).toMatchObject({
      confirmDuplicate: true,
      referenceSnapshotToken: 'TOKEN_FROM_409_V2',
    });
    expect((await screen.findByRole('status')).textContent).toContain('Point of interest updated successfully.');
  });

  it('handles 503 on PUT by displaying MSG127 and preserving draft', async () => {
    submitPoiUpdateMock.mockRejectedValueOnce(new UpdatePoiApiError('unavailable', 503));
    await openReady();
    fireEvent.change(screen.getByLabelText(/POI Name/), { target: { value: 'Kept On 503' } });
    clickSave();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('TripMate is temporarily unable to process your request');
    expect((screen.getByLabelText(/POI Name/) as HTMLInputElement).value).toBe('Kept On 503');
  });
});
