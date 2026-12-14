import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as preferencesApi from '@/features/account/preferences/travelPreferencesApi';
import { AuthStorage } from '@/features/auth/session/authSession';
import * as stayApi from '@/features/stays/stayApi';

import { CreateSchedulingRequestForm } from '../components/CreateSchedulingRequestForm';
import { getVietnamTomorrowDateString } from '../types/schedulingTypes';
import { loadPlanDraft, savePlanDraft, type PlanDraft } from '../utils/planDraft';

vi.mock('../services/placeSearchApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/placeSearchApi')>()),
  getBrowserLocation: vi.fn(async () => ({ latitude: 15.9686, longitude: 108.2607 })),
}));
vi.mock('../components/maps/LazyMaps', () => ({ LazyRadiusMap: () => null }));

async function flush() {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const startLabel = () => screen.getByTestId('start-point-label').textContent;

async function fillForm() {
  fireEvent.click(screen.getByRole('button', { name: /Dùng vị trí hiện tại/ }));
  await flush();
  fireEvent.change(field('start-date'), { target: { value: '2099-05-20' } });
  fireEvent.change(field('start-time'), { target: { value: '09:30' } });
  fireEvent.change(field('end-time'), { target: { value: '18:00' } });
}

/** Leaving the page unmounts the form; coming back mounts a new one. */
async function leaveAndReturn(props: { userId?: number; stayPoiId?: number } = { userId: 7 }) {
  cleanup();
  render(<CreateSchedulingRequestForm {...props} />);
  await flush();
}

describe('planning form draft', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(preferencesApi, 'getTravelPreferences').mockRejectedValue(new Error('offline'));
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps what the Traveler entered after leaving the page', async () => {
    render(<CreateSchedulingRequestForm userId={7} />);
    await fillForm();

    await leaveAndReturn();

    expect(startLabel()).toBe('Vị trí hiện tại');
    expect(field('start-date').value).toBe('2099-05-20');
    expect(field('start-time').value).toBe('09:30');
    expect(field('end-time').value).toBe('18:00');
  });

  it('does not show the draft to another account', async () => {
    render(<CreateSchedulingRequestForm userId={7} />);
    await fillForm();

    await leaveAndReturn({ userId: 8 });

    expect(startLabel()).toBe('Chưa chọn điểm xuất phát');
  });

  it('forgets the draft on sign out', async () => {
    render(<CreateSchedulingRequestForm userId={7} />);
    await fillForm();

    AuthStorage.clear();
    await leaveAndReturn();

    expect(startLabel()).toBe('Chưa chọn điểm xuất phát');
  });

  it('moves a start that is already past to tomorrow', async () => {
    render(<CreateSchedulingRequestForm userId={7} />);
    fireEvent.change(field('start-date'), { target: { value: '2020-01-01' } });

    await leaveAndReturn();

    expect(field('start-date').value).toBe(getVietnamTomorrowDateString());
  });

  it('lets the hotel from the link replace the drafted start point', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValue({
      poiId: 55,
      name: 'Khách sạn Biển',
      latitude: 16.06,
      longitude: 108.24,
    });
    vi.spyOn(stayApi, 'canUseStayStartPoint').mockReturnValue(true);
    render(<CreateSchedulingRequestForm userId={7} />);
    await fillForm();

    await leaveAndReturn({ userId: 7, stayPoiId: 55 });

    expect(startLabel()).toBe('Khách sạn Biển');
    expect(field('start-time').value).toBe('09:30');
  });

  it('still follows the saved preference for a transport mode never chosen by hand', async () => {
    render(<CreateSchedulingRequestForm userId={7} />);
    await fillForm();
    vi.spyOn(preferencesApi, 'getTravelPreferences').mockResolvedValue({
      ok: true,
      data: { preferredTransportMode: 'Car' },
    } as never);

    await leaveAndReturn();

    expect(screen.getByText(/TripMate đã tự động điền phương tiện/)).toBeDefined();
  });

  it('saves and restores optional multi-day fields while staying backward-compatible with legacy drafts', () => {
    const legacyDraft: PlanDraft = {
      startPoint: null,
      hotelStartLabel: null,
      selectedStayPoiId: null,
      explorationPoi: null,
      endPoi: null,
      mandatoryPois: [],
      startDate: '2099-05-20',
      startTime: '08:00',
      endTime: '16:00',
      searchRadiusKm: 10,
      returnToStart: true,
      restPreference: 'Auto',
      budgetVnd: '',
      lunchBreak: false,
    };
    savePlanDraft(7, legacyDraft);
    const loadedLegacy = loadPlanDraft(7);
    expect(loadedLegacy?.startDate).toBe('2099-05-20');
    expect(loadedLegacy?.dayCount).toBeUndefined();
    expect(loadedLegacy?.lodging).toBeUndefined();

    const multiDayDraft: PlanDraft = {
      ...legacyDraft,
      dayCount: 3,
      tripTitle: 'Đà Nẵng 3 ngày',
      lodging: {
        label: 'Khách sạn Biển Xanh',
        latitude: 16.062,
        longitude: 108.246,
        stayPoiId: 3801,
      },
      tripDayHours: [
        { startTime: '08:00', endTime: '20:00' },
        { startTime: '08:30', endTime: '19:30' },
        { startTime: '09:00', endTime: '17:00' },
      ],
    };
    savePlanDraft(7, multiDayDraft);
    const loadedMulti = loadPlanDraft(7);
    expect(loadedMulti?.dayCount).toBe(3);
    expect(loadedMulti?.tripTitle).toBe('Đà Nẵng 3 ngày');
    expect(loadedMulti?.lodging?.stayPoiId).toBe(3801);
    expect(loadedMulti?.tripDayHours).toHaveLength(3);
    expect(loadedMulti?.tripDayHours?.[1]).toEqual({ startTime: '08:30', endTime: '19:30' });
  });
});
