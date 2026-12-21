import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { consumeTourRecommendationsStale } from '@/features/public/tours/utils/recommendationSync';

import { preferenceMessages } from '../resources/messages';
import { TravelPreferencesForm } from '../TravelPreferencesForm';
import * as api from '../travelPreferencesApi';
import {
  EMPTY_PREFERENCES,
  PREFERENCE_ERROR_CODES,
  type TravelPreferenceOptions,
  type TravelPreferences,
} from '../travelPreferencesTypes';

vi.mock('../travelPreferencesApi', () => ({
  updateTravelPreferences: vi.fn(),
}));

const options: TravelPreferenceOptions = {
  interests: [
    { key: 'culinary', source: 'Category', label: 'Ẩm thực' },
    { key: 'Beach', source: 'Category' },
    { key: 'Culture', source: 'Category' },
    { key: 'Hải sản', source: 'Tag', label: 'Hải sản' },
  ],
  preferredTransportModes: ['Walking', 'Motorbike', 'Car', 'PublicTransit'],
  travelPaces: ['Relaxed', 'Moderate', 'Fast'],
  foodPreferences: ['NoRestriction', 'Vegetarian', 'Vegan', 'Halal', 'NoSeafood'],
  riskTolerances: ['Low', 'Medium', 'High'],
};

const saved: TravelPreferences = {
  interests: ['Beach'],
  preferredTransportMode: 'Motorbike',
  travelPace: null,
  riskTolerance: null,
  foodPreferences: [],
  updatedAtUtc: '2026-10-13T06:00:00Z',
};

function renderForm(initial: TravelPreferences = EMPTY_PREFERENCES, extra: Partial<Parameters<typeof TravelPreferencesForm>[0]> = {}) {
  return render(<TravelPreferencesForm options={options} initialPreferences={initial} {...extra} />);
}

const saveButton = () => screen.getByRole('button', { name: /Lưu sở thích/ });

describe('TravelPreferencesForm', () => {
  it('counts a legacy key once when two labels match the same preset', () => {
    renderForm(EMPTY_PREFERENCES, { options: { ...options, interests: [
      { key: 'adventure', source: 'Tag', label: 'Phiêu lưu' },
      { key: 'adventure', source: 'Tag', label: 'Giải trí' },
    ] } });
    fireEvent.click(screen.getByRole('button', { name: 'Khám phá năng động' }));
    expect(screen.getByText('Đang chọn (1)')).toBeDefined();
  });

  beforeEach(() => {
    vi.mocked(api.updateTravelPreferences).mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders exactly the five UC-09 dimensions with labels from the resource file', () => {
    renderForm();

    expect(screen.getByRole('group', { name: /Sở thích trải nghiệm/ })).toBeDefined();
    expect(screen.getByRole('group', { name: /Phương tiện ưu tiên/ })).toBeDefined();
    expect(screen.getByRole('group', { name: /Nhịp độ du lịch/ })).toBeDefined();
    expect(screen.getByRole('group', { name: /Chế độ ăn uống/ })).toBeDefined();
    expect(screen.getByRole('group', { name: /Mức độ chấp nhận rủi ro/ })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Biển' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Ẩm thực' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Hải sản' })).toBeDefined();
    expect(screen.queryByText(/Phong cách chuyến đi/)).toBeNull();
    expect(screen.queryByText(/Tự động áp dụng/)).toBeNull();
  });

  it('pre-selects nothing when the server returned no preferences', () => {
    renderForm();

    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0);
  });

  it('shows saved values as selected', () => {
    renderForm(saved);

    expect(screen.getByRole('button', { name: 'Biển' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Xe máy' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps a saved legacy culinary key selected under its API label', () => {
    renderForm({ ...saved, interests: ['culinary'] });

    expect(screen.getByRole('button', { name: 'Ẩm thực' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('displays the API label and submits the dynamic raw key', async () => {
    vi.mocked(api.updateTravelPreferences).mockResolvedValue({ ok: true, data: saved });
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Hải sản' }));
    fireEvent.click(saveButton());

    await waitFor(() => expect(api.updateTravelPreferences).toHaveBeenCalled());
    expect(vi.mocked(api.updateTravelPreferences).mock.calls[0][0].interests).toEqual(['Hải sản']);
  });

  it('saves the complete empty state and shows MSG21 only after 200', async () => {
    vi.mocked(api.updateTravelPreferences).mockResolvedValue({ ok: true, data: EMPTY_PREFERENCES });
    renderForm();

    fireEvent.click(saveButton());

    await waitFor(() => expect(screen.getByText(preferenceMessages.locked.MSG21)).toBeDefined());
    expect(api.updateTravelPreferences).toHaveBeenCalledWith({
      interests: [],
      preferredTransportMode: null,
      travelPace: null,
      riskTolerance: null,
      foodPreferences: [],
    });
  });

  it('sends selected keys (not labels) and toggles single selections off', async () => {
    vi.mocked(api.updateTravelPreferences).mockResolvedValue({ ok: true, data: saved });
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Biển' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ô tô / Taxi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nhanh' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nhanh' }));
    fireEvent.click(saveButton());

    await waitFor(() => expect(api.updateTravelPreferences).toHaveBeenCalled());
    expect(vi.mocked(api.updateTravelPreferences).mock.calls[0][0]).toMatchObject({
      interests: ['Beach'],
      preferredTransportMode: 'Car',
      travelPace: null,
    });
  });

  it('keeps NoRestriction exclusive in the food selection', async () => {
    vi.mocked(api.updateTravelPreferences).mockResolvedValue({ ok: true, data: saved });
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Thuần chay' }));
    fireEvent.click(screen.getByRole('button', { name: 'Không kiêng cữ' }));
    expect(screen.getByRole('button', { name: 'Thuần chay' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Halal' }));
    expect(screen.getByRole('button', { name: 'Không kiêng cữ' }).getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(saveButton());
    await waitFor(() => expect(api.updateTravelPreferences).toHaveBeenCalled());
    expect(vi.mocked(api.updateTravelPreferences).mock.calls[0][0].foodPreferences).toEqual(['Halal']);
  });

  it('blocks an 11th interest with the catalog message', () => {
    const many: TravelPreferenceOptions = {
      ...options,
      interests: Array.from({ length: 11 }, (_, index) => ({ key: `Interest ${index}`, source: 'Tag' as const })),
    };
    render(<TravelPreferencesForm options={many} initialPreferences={EMPTY_PREFERENCES} />);

    for (let index = 0; index < 11; index += 1) {
      fireEvent.click(screen.getByRole('button', { name: `Interest ${index}` }));
    }

    expect(screen.getByText(preferenceMessages.catalog.errors[PREFERENCE_ERROR_CODES.tooManyInterests])).toBeDefined();
    expect(screen.getByRole('button', { name: 'Interest 10' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('shows backend field errors under the field and keeps the selection', async () => {
    vi.mocked(api.updateTravelPreferences).mockResolvedValue({
      ok: false,
      kind: 'validation',
      fieldErrors: { interests: PREFERENCE_ERROR_CODES.invalidOption },
    });
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Văn hóa' }));
    fireEvent.click(saveButton());

    expect(
      await screen.findByText(preferenceMessages.catalog.errors[PREFERENCE_ERROR_CODES.invalidOption]),
    ).toBeDefined();
    expect(screen.getByRole('button', { name: 'Văn hóa' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText(preferenceMessages.locked.MSG21)).toBeNull();
  });

  it('uses the catalog fallback for a 400 without a known field', async () => {
    vi.mocked(api.updateTravelPreferences).mockResolvedValue({ ok: false, kind: 'validation', fieldErrors: {} });
    renderForm();

    fireEvent.click(saveButton());

    expect(await screen.findByText(preferenceMessages.catalog.unknownField)).toBeDefined();
  });

  it('shows MSG127 on failure and never claims success', async () => {
    vi.mocked(api.updateTravelPreferences).mockResolvedValue({ ok: false, kind: 'failure' });
    renderForm();

    fireEvent.click(saveButton());

    expect(await screen.findByText(preferenceMessages.locked.MSG127)).toBeDefined();
    expect(screen.queryByText(preferenceMessages.locked.MSG21)).toBeNull();
  });

  it('reports 401/403 to the page', async () => {
    const onAccessProblem = vi.fn();
    vi.mocked(api.updateTravelPreferences).mockResolvedValue({ ok: false, kind: 'sessionExpired' });
    renderForm(EMPTY_PREFERENCES, { onAccessProblem });

    fireEvent.click(saveButton());

    await waitFor(() => expect(onAccessProblem).toHaveBeenCalledWith('sessionExpired'));
  });

  it('prevents a duplicate submit while the request is pending', async () => {
    let resolve: (value: Awaited<ReturnType<typeof api.updateTravelPreferences>>) => void = () => {};
    vi.mocked(api.updateTravelPreferences).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    renderForm();

    fireEvent.click(saveButton());
    fireEvent.click(saveButton());

    expect(api.updateTravelPreferences).toHaveBeenCalledTimes(1);
    resolve({ ok: true, data: EMPTY_PREFERENCES });
    await waitFor(() => expect(screen.getByText(preferenceMessages.locked.MSG21)).toBeDefined());
  });

  it('clears all values only after confirmation and sends nothing until Save', async () => {
    vi.mocked(api.updateTravelPreferences).mockResolvedValue({ ok: true, data: EMPTY_PREFERENCES });
    renderForm(saved);

    fireEvent.click(screen.getByRole('button', { name: /Đặt lại tất cả/ }));
    expect(screen.getByText(preferenceMessages.catalog.clearConfirm)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đặt lại' }));

    expect(screen.getByRole('button', { name: 'Biển' }).getAttribute('aria-pressed')).toBe('false');
    expect(api.updateTravelPreferences).not.toHaveBeenCalled();

    fireEvent.click(saveButton());
    await waitFor(() => expect(api.updateTravelPreferences).toHaveBeenCalled());
    expect(vi.mocked(api.updateTravelPreferences).mock.calls[0][0].interests).toEqual([]);
  });

  it('asks MSG23 via leave modal with Save & Leave before following a link with unsaved changes', async () => {
    vi.mocked(api.updateTravelPreferences).mockResolvedValue({ ok: true, data: saved });
    const onNavigate = vi.fn();
    render(
      <>
        <a href="/account/profile">Hồ sơ</a>
        <TravelPreferencesForm options={options} initialPreferences={EMPTY_PREFERENCES} onNavigate={onNavigate} />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Biển' }));
    const allowed = fireEvent.click(screen.getByRole('link', { name: 'Hồ sơ' }));

    expect(allowed).toBe(false);
    expect(screen.getByRole('dialog')).toBeDefined();
    expect(screen.getByText(preferenceMessages.locked.MSG23)).toBeDefined();

    // Staying closes modal without navigating
    fireEvent.click(screen.getByRole('button', { name: 'Ở lại' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onNavigate).not.toHaveBeenCalled();

    // Re-open and choose Save & Leave
    fireEvent.click(screen.getByRole('link', { name: 'Hồ sơ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu & thoát' }));
    await waitFor(() => expect(api.updateTravelPreferences).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith('/account/profile'));
  });

  it('does not show leave modal when nothing changed', () => {
    const onNavigate = vi.fn();
    render(
      <>
        <a href="#profile">Hồ sơ</a>
        <TravelPreferencesForm options={options} initialPreferences={saved} onNavigate={onNavigate} />
      </>,
    );

    fireEvent.click(screen.getByRole('link', { name: 'Hồ sơ' }));

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('applies presets, supports Undo after clearing interests, shows PublicTransit note, and offers Retry on error', async () => {
    vi.mocked(api.updateTravelPreferences)
      .mockResolvedValueOnce({ ok: false, kind: 'failure' })
      .mockResolvedValueOnce({ ok: true, data: saved });

    renderForm();

    // Preset fills matching options in one tap
    fireEvent.click(screen.getByRole('button', { name: 'Nghỉ dưỡng & Ẩm thực' }));
    expect(screen.getByRole('button', { name: 'Biển' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Ô tô / Taxi' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Thư thả' }).getAttribute('aria-pressed')).toBe('true');

    // PublicTransit shows itinerary-prefill scope hint
    fireEvent.click(screen.getByRole('button', { name: 'Phương tiện công cộng' }));
    expect(screen.getByText(/Tạo lịch trình cá nhân hiện ưu tiên điền sẵn/)).toBeDefined();

    // Clear interests triggers Undo bar which restores them
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn hết' }));
    expect(screen.getByRole('button', { name: 'Biển' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    expect(screen.getByRole('button', { name: 'Biển' }).getAttribute('aria-pressed')).toBe('true');

    // Save error preserves selections and offers Retry
    fireEvent.click(saveButton());
    expect(await screen.findByText(preferenceMessages.locked.MSG127)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Biển' }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Thử lưu lại' }));
    await waitFor(() => expect(screen.getByText(preferenceMessages.locked.MSG21)).toBeDefined());
  });

  it('shows the empty-catalogue hint and keeps the rest usable', () => {
    render(<TravelPreferencesForm options={{ ...options, interests: [] }} initialPreferences={EMPTY_PREFERENCES} />);

    expect(screen.getByText(preferenceMessages.catalog.emptyInterests)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Đi bộ' })).toBeDefined();
  });

  it('marks tour recommendations stale after a successful save', async () => {
    consumeTourRecommendationsStale();
    vi.mocked(api.updateTravelPreferences).mockResolvedValue({ ok: true, data: saved });
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Biển' }));
    fireEvent.click(saveButton());

    await waitFor(() => expect(screen.getByText(preferenceMessages.locked.MSG21)).toBeDefined());
    expect(consumeTourRecommendationsStale()).toBe(true);
    expect(consumeTourRecommendationsStale()).toBe(false);
  });

  it('renders grouped sections, category tabs, diacritic-insensitive search, and selected summary tray for large catalogs', () => {
    const largeCatalog: TravelPreferenceOptions = {
      ...options,
      interests: [
        { key: 'culture', source: 'Tag', label: 'Văn hóa' },
        { key: 'heritage', source: 'Tag', label: 'Di sản' },
        { key: 'museum', source: 'Tag', label: 'Bảo tàng' },
        { key: 'beach', source: 'Tag', label: 'Biển' },
        { key: 'Ngắm hoàng hôn', source: 'Tag', label: 'Ngắm hoàng hôn' },
        { key: 'Ngắm bình minh', source: 'Tag', label: 'Ngắm bình minh' },
        { key: 'culinary', source: 'Tag', label: 'Ẩm thực' },
        { key: 'Hải sản', source: 'Tag', label: 'Hải sản' },
        { key: 'Cà phê', source: 'Tag', label: 'Cà phê' },
        { key: 'Bánh mì', source: 'Tag', label: 'Bánh mì' },
        { key: 'photography', source: 'Tag', label: 'Chụp ảnh' },
        { key: 'Chèo SUP', source: 'Tag', label: 'Chèo SUP' },
        { key: 'Cặp đôi', source: 'Tag', label: 'Cặp đôi' },
        { key: 'Gia đình', source: 'Tag', label: 'Gia đình' },
      ],
    };

    render(<TravelPreferencesForm options={largeCatalog} initialPreferences={{ ...EMPTY_PREFERENCES, interests: ['culture'] }} />);

    // Selected summary tray shows current selection and supports quick remove
    expect(screen.getByText('Đang chọn (1)')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Bỏ chọn Văn hóa' })).toBeDefined();

    // Category tabs filter groups
    const activitiesTab = screen.getByRole('tab', { name: /Ẩm thực & Trải nghiệm/ });
    fireEvent.click(activitiesTab);
    expect(screen.getByRole('button', { name: 'Ẩm thực' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Biển' })).toBeNull();

    // Switch back to All and search without diacritics
    fireEvent.click(screen.getByRole('tab', { name: /Tất cả/ }));
    const searchInput = screen.getByLabelText('Tìm kiếm sở thích');
    fireEvent.change(searchInput, { target: { value: 'hoang hon' } });
    expect(screen.getByRole('button', { name: 'Ngắm hoàng hôn' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Hải sản' })).toBeNull();

    // Empty search state offers reset button
    fireEvent.change(searchInput, { target: { value: 'khong-ton-tai' } });
    expect(screen.getByText(/Không tìm thấy sở thích phù hợp/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa từ khóa' }));
    expect(screen.getByRole('button', { name: 'Hải sản' })).toBeDefined();

    // Remove via summary tray
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn Văn hóa' }));
    expect(screen.queryByText(/Đang chọn \(/)).toBeNull();
  });
});
