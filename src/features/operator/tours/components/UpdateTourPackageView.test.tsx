import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UpdateTourPackageView } from './UpdateTourPackageView';
import { OperatorTourValidationError } from '../services/operatorTourService';
import type { TourPackageDto } from '../types/tourLifecycle';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  createOrResumeDraftVersion: vi.fn(),
  saveDraftVersion: vi.fn(),
  submitDraftVersion: vi.fn(),
  discardDraftVersion: vi.fn(),
  evaluateItineraryWarningsPreview: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
  }),
}));

vi.mock('../services/operatorTourService', async () => {
  const actual = await vi.importActual<typeof import('../services/operatorTourService')>('../services/operatorTourService');
  return {
    ...actual,
    createOrResumeDraftVersion: mocks.createOrResumeDraftVersion,
    saveDraftVersion: mocks.saveDraftVersion,
    submitDraftVersion: mocks.submitDraftVersion,
    discardDraftVersion: mocks.discardDraftVersion,
    evaluateItineraryPreview: mocks.evaluateItineraryWarningsPreview,
    evaluateItineraryWarningsPreview: mocks.evaluateItineraryWarningsPreview,
  };
});

vi.mock('./useTourCatalogues', () => ({
  useTourCatalogues: () => ({
    categories: [{ categoryId: 3, code: 'NATURE', name: 'Nature' }],
    destinations: [
      { destinationId: 1, name: 'Đà Nẵng' },
      { destinationId: 2, name: 'Quảng Nam' },
    ],
    policies: [{ id: 7, name: 'Standard scheduled departure', description: null, rules: [] }],
    pois: [{ id: 11, name: 'Bà Nà Hills', categoryName: 'Nature', address: null, averageVisitDurationMinutes: 120 }],
    loading: false,
    error: null,
  }),
}));

const mockTourDraft: TourPackageDto = {
  id: 'tour-ba-na',
  tourCode: 'TP-0142',
  operatorUserId: 101,
  title: 'Khám phá Bà Nà Hills - Cầu Vàng',
  destination: 'Đà Nẵng',
  destinationIds: [1],
  category: 'Di sản & Thiên nhiên',
  durationDays: 1,
  basePrice: 1250000,
  maxCapacity: 30,
  description: 'Trải nghiệm cáp treo đạt kỷ lục thế giới và ngắm nhìn Cầu Vàng hùng vĩ.',
  cancellationPolicy: 'Hoàn tiền 100% khi hủy trước ngày khởi hành 24 giờ.',
  status: 'Draft',
  version: 1,
  itinerary: [
    {
      dayNo: 1,
      title: 'Ngày 1: Bà Nà Hills trọn ngày',
      activities: [
        {
          id: 'act-1',
          time: '08:00',
          poiName: 'Cáp treo Bà Nà',
          stayDurationMinutes: 60,
          transport: 'Cáp treo',
        },
      ],
    },
  ],
  schedules: [
    {
      id: 'sch-1',
      departureDate: '2026-11-20',
      returnDate: '2026-11-20',
      totalCapacity: 30,
      reservedCapacity: 0,
      meetingPoint: 'Khách sạn trung tâm',
      status: 'Scheduled',
    },
  ],
  media: [],
  createdAt: '2026-10-01',
  updatedAt: '2026-10-01',
};

const approvedTourBase: TourPackageDto = {
  ...mockTourDraft,
  status: 'Approved',
  schedules: [
    { id: 'sch-1', departureDate: '2026-11-20', returnDate: '2026-11-20', totalCapacity: 30, reservedCapacity: 12, meetingPoint: 'Khách sạn trung tâm', status: 'Scheduled' },
  ],
};

function draftFor(liveTour: TourPackageDto, overrides: Partial<TourPackageDto> = {}): TourPackageDto {
  return { ...liveTour, id: `${liveTour.id}-pending-change`, status: 'Draft', ...overrides };
}

describe('UpdateTourPackageView (UC-36 Screen #42)', () => {
  beforeEach(() => {
    // Keep the fixed November departure fixture in the future without faking async UI timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-01T00:00:00Z'));
    vi.clearAllMocks();
    mocks.createOrResumeDraftVersion.mockReset();
    mocks.saveDraftVersion.mockReset();
    mocks.submitDraftVersion.mockReset();
    mocks.discardDraftVersion.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders pre-filled tour package fields for editing draft', () => {
    render(<UpdateTourPackageView initialTour={mockTourDraft} isDemo={false} />);

    expect(screen.getByDisplayValue('Khám phá Bà Nà Hills - Cầu Vàng')).toBeDefined();
    expect((screen.getByRole('checkbox', { name: 'Đà Nẵng' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('checkbox', { name: 'Quảng Nam' }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByDisplayValue('1250000')).toBeDefined();
    expect(screen.getByText('Khởi hành 20/11/2026')).toBeDefined();
  });

  it('fills in missing itinerary days from an existing tour duration', () => {
    render(<UpdateTourPackageView initialTour={{ ...mockTourDraft, durationDays: 3 }} isDemo={false} />);

    expect(screen.getByText('Ngày 3')).toBeDefined();
  });

  it('does not claim the backend is unavailable in real mode (UC-35/36 are integrated)', () => {
    render(<UpdateTourPackageView initialTour={mockTourDraft} isDemo={false} />);

    expect(screen.queryByText(/đang chờ kết nối/i)).toBeNull();
  });

  it('enforces read-only mode when status is Pending (MSG122)', () => {
    const pendingTour: TourPackageDto = {
      ...mockTourDraft,
      status: 'Pending',
    };

    render(<UpdateTourPackageView initialTour={pendingTour} isDemo={false} />);

    // Read-only notification banner
    expect(
      screen.getByText(/Gói tour đang chờ kiểm duyệt/i)
    ).toBeDefined();

    // Inputs should be disabled
    const titleInput = screen.getByLabelText(/Tên gói tour/i) as HTMLInputElement;
    expect(titleInput.disabled).toBe(true);
  });

  describe('Approved/Published tour → draft version (TM-82 / UC-36)', () => {
    it('edge case 1: creates a draft version on mount and shows the live-bookings notice', async () => {
      const draft = draftFor(approvedTourBase);
      mocks.createOrResumeDraftVersion.mockResolvedValue(draft);

      render(<UpdateTourPackageView initialTour={approvedTourBase} isDemo={false} />);

      await waitFor(() => expect(mocks.createOrResumeDraftVersion).toHaveBeenCalledWith(approvedTourBase.id, approvedTourBase));
      await waitFor(() => expect(screen.getByText(/12 chỗ đã xác nhận đặt chỗ/i)).toBeDefined());
      expect(screen.getByText(/Lưu vào bản nháp/i)).toBeDefined();
      // The live tour's own status never changes to reflect the draft being edited, and uses Vietnamese labels.
      expect(screen.getByText('Đã duyệt')).toBeDefined();
      expect(screen.queryByText('Approved')).toBeNull();
    });

    it('edge case 2: resuming an already-open draft calls create-or-resume exactly once, not twice', async () => {
      const draft = draftFor(approvedTourBase, { status: 'PendingReview' });
      mocks.createOrResumeDraftVersion.mockResolvedValue(draft);

      render(<UpdateTourPackageView initialTour={approvedTourBase} isDemo={false} />);

      await waitFor(() => expect(mocks.createOrResumeDraftVersion).toHaveBeenCalledTimes(1));
    });

    it('edge case 3: a draft in PendingReview locks the form read-only', async () => {
      const draft = draftFor(approvedTourBase, { status: 'PendingReview' });
      mocks.createOrResumeDraftVersion.mockResolvedValue(draft);

      render(<UpdateTourPackageView initialTour={approvedTourBase} isDemo={false} />);

      await waitFor(() => expect(screen.getByText(/Gói tour đang chờ kiểm duyệt/i)).toBeDefined());
      const titleInput = screen.getByLabelText(/Tên gói tour/i) as HTMLInputElement;
      expect(titleInput.disabled).toBe(true);
    });

    it('edge case 4: discarding a Draft/Rejected draft version calls discardDraftVersion and returns to the list', async () => {
      const draft = draftFor(approvedTourBase, { status: 'Rejected', rejectionReason: 'Thiếu ảnh' });
      mocks.createOrResumeDraftVersion.mockResolvedValue(draft);
      mocks.discardDraftVersion.mockResolvedValue(undefined);

      render(<UpdateTourPackageView initialTour={approvedTourBase} isDemo={false} />);

      const discardBtn = await screen.findByRole('button', { name: /Bỏ bản nháp/i });
      fireEvent.click(discardBtn);

      await waitFor(() => expect(mocks.discardDraftVersion).toHaveBeenCalledWith(approvedTourBase.id, draft.id));
      await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/partner/tours'));
    });

    it('edge case 7: a Rejected draft version shows its own rejection reason, and submit resubmits the same draft', async () => {
      const draft = draftFor(approvedTourBase, { status: 'Rejected', rejectionReason: 'Thiếu thông tin xe đưa đón.' });
      mocks.createOrResumeDraftVersion.mockResolvedValue(draft);
      mocks.submitDraftVersion.mockResolvedValue({ status: 'SUCCESS', data: { ...draft, status: 'PendingReview' } });

      render(<UpdateTourPackageView initialTour={approvedTourBase} isDemo={false} />);

      await waitFor(() => expect(screen.getByText(/Thiếu thông tin xe đưa đón\./i)).toBeDefined());
      const submitBtn = screen.getByRole('button', { name: /Gửi xét duyệt/i });
      fireEvent.click(submitBtn);

      await waitFor(() => expect(mocks.submitDraftVersion).toHaveBeenCalledWith(approvedTourBase.id, draft.id, approvedTourBase));
      // Never routes to the old UC-37 first-time-submission page.
      expect(mocks.push).not.toHaveBeenCalledWith(expect.stringContaining('/submit'));
    });

    it('save button calls saveDraftVersion, never the old createTour(sourceTourId) path', async () => {
      const draft = draftFor(approvedTourBase);
      mocks.createOrResumeDraftVersion.mockResolvedValue(draft);
      mocks.saveDraftVersion.mockResolvedValue({ status: 'SUCCESS', data: draft });

      render(<UpdateTourPackageView initialTour={approvedTourBase} isDemo={false} />);

      const saveBtn = await screen.findByRole('button', { name: /Lưu bản nháp/i });
      fireEvent.click(saveBtn);

      await waitFor(() => expect(mocks.saveDraftVersion).toHaveBeenCalledWith(
        approvedTourBase.id, draft.id, expect.anything(), approvedTourBase,
      ));
    });
  });

  describe('Gửi xét duyệt with unsaved edits on an Approved tour (TM-82 amendment 1)', () => {
    const editTitle = async () => {
      const titleInput = (await screen.findByLabelText(/Tên gói tour/i)) as HTMLInputElement;
      fireEvent.change(titleInput, { target: { value: 'Tên đã chỉnh sửa chưa lưu' } });
    };

    it('saves the dirty form first and only then submits the draft version', async () => {
      const draft = draftFor(approvedTourBase);
      const order: string[] = [];
      mocks.createOrResumeDraftVersion.mockResolvedValue(draft);
      mocks.saveDraftVersion.mockImplementation(async () => { order.push('save'); return { status: 'SUCCESS', data: draft }; });
      mocks.submitDraftVersion.mockImplementation(async () => { order.push('submit'); return { status: 'SUCCESS', data: { ...draft, status: 'PendingReview' } }; });

      render(<UpdateTourPackageView initialTour={approvedTourBase} isDemo={false} />);
      await editTitle();
      fireEvent.click(screen.getByRole('button', { name: /Gửi xét duyệt/i }));

      await waitFor(() => expect(mocks.submitDraftVersion).toHaveBeenCalledTimes(1));
      expect(order).toEqual(['save', 'submit']);
      expect(mocks.saveDraftVersion).toHaveBeenCalledWith(
        approvedTourBase.id, draft.id,
        expect.objectContaining({ title: 'Tên đã chỉnh sửa chưa lưu' }), approvedTourBase,
      );
    });

    it('does not submit when saving the edits returns an error, and keeps the edits', async () => {
      const draft = draftFor(approvedTourBase);
      mocks.createOrResumeDraftVersion.mockResolvedValue(draft);
      mocks.saveDraftVersion.mockResolvedValue({ status: 'ERROR', message: 'Lưu thất bại' });

      render(<UpdateTourPackageView initialTour={approvedTourBase} isDemo={false} />);
      await editTitle();
      fireEvent.click(screen.getByRole('button', { name: /Gửi xét duyệt/i }));

      await waitFor(() => expect(screen.getByText(/Lưu thất bại/i)).toBeDefined());
      expect(mocks.submitDraftVersion).not.toHaveBeenCalled();
      expect((screen.getByLabelText(/Tên gói tour/i) as HTMLInputElement).value).toBe('Tên đã chỉnh sửa chưa lưu');
    });

    it('does not submit when the server rejects the edits as invalid', async () => {
      const draft = draftFor(approvedTourBase);
      mocks.createOrResumeDraftVersion.mockResolvedValue(draft);
      mocks.saveDraftVersion.mockRejectedValue(new OperatorTourValidationError({ title: 'Tên không hợp lệ' }, 'invalid'));

      render(<UpdateTourPackageView initialTour={approvedTourBase} isDemo={false} />);
      await editTitle();
      fireEvent.click(screen.getByRole('button', { name: /Gửi xét duyệt/i }));

      await waitFor(() => expect(mocks.saveDraftVersion).toHaveBeenCalledTimes(1));
      expect(mocks.submitDraftVersion).not.toHaveBeenCalled();
    });

    it('shows the submit error but keeps the saved draft when submit fails after a successful save', async () => {
      const draft = draftFor(approvedTourBase);
      mocks.createOrResumeDraftVersion.mockResolvedValue(draft);
      mocks.saveDraftVersion.mockResolvedValue({ status: 'SUCCESS', data: draft });
      mocks.submitDraftVersion.mockResolvedValue({ status: 'ERROR', message: 'Gửi thất bại' });

      render(<UpdateTourPackageView initialTour={approvedTourBase} isDemo={false} />);
      await editTitle();
      fireEvent.click(screen.getByRole('button', { name: /Gửi xét duyệt/i }));

      await waitFor(() => expect(screen.getByText(/Gửi thất bại/i)).toBeDefined());
      expect(mocks.saveDraftVersion).toHaveBeenCalledTimes(1);

      // Retry: the form is clean now, so only submit runs again (no second save).
      mocks.submitDraftVersion.mockResolvedValue({ status: 'SUCCESS', data: { ...draft, status: 'PendingReview' } });
      fireEvent.click(screen.getByRole('button', { name: /Gửi xét duyệt/i }));
      await waitFor(() => expect(mocks.submitDraftVersion).toHaveBeenCalledTimes(2));
      expect(mocks.saveDraftVersion).toHaveBeenCalledTimes(1);
    });

    it('runs one save and one submit when the button is clicked twice quickly', async () => {
      const draft = draftFor(approvedTourBase);
      mocks.createOrResumeDraftVersion.mockResolvedValue(draft);
      mocks.saveDraftVersion.mockResolvedValue({ status: 'SUCCESS', data: draft });
      mocks.submitDraftVersion.mockResolvedValue({ status: 'SUCCESS', data: { ...draft, status: 'PendingReview' } });

      render(<UpdateTourPackageView initialTour={approvedTourBase} isDemo={false} />);
      await editTitle();
      const button = screen.getByRole('button', { name: /Gửi xét duyệt/i });
      fireEvent.click(button);
      fireEvent.click(button);

      await waitFor(() => expect(mocks.submitDraftVersion).toHaveBeenCalledTimes(1));
      expect(mocks.saveDraftVersion).toHaveBeenCalledTimes(1);
    });
  });

  it('displays rejection notice if tour status is Rejected', () => {
    const rejectedTour: TourPackageDto = {
      ...mockTourDraft,
      status: 'Rejected',
      rejectionReason: 'Thiếu hình ảnh chất lượng cao và thông tin xe đưa đón chưa rõ ràng.',
    };

    render(<UpdateTourPackageView initialTour={rejectedTour} isDemo={false} />);

    expect(screen.getByText(/Lý do từ chối từ Nhân viên kiểm duyệt:/i)).toBeDefined();
    expect(
      screen.getByText(/Thiếu hình ảnh chất lượng cao và thông tin xe đưa đón chưa rõ ràng./i)
    ).toBeDefined();
  });

  it('enforces BR-61 capacity floor validation on client update', async () => {
    const tourWithBookings: TourPackageDto = {
      ...mockTourDraft,
      schedules: [
        {
          id: 'sch-1',
          departureDate: '2026-11-20',
          returnDate: '2026-11-20',
          totalCapacity: 30,
          reservedCapacity: 15, // 15 slots sold!
          meetingPoint: 'Khách sạn trung tâm',
          status: 'Scheduled',
        },
      ],
    };

    render(<UpdateTourPackageView initialTour={tourWithBookings} isDemo={false} />);

    const capInput = screen.getByLabelText(/Sức chứa tổng cộng/i);
    // Lower capacity below sold slots (from 30 to 10)
    fireEvent.change(capInput, { target: { value: '10' } });

    const saveBtn = screen.getByRole('button', { name: /Lưu thay đổi/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Sức chứa không được giảm xuống dưới số lượng chỗ đã bán/i)
      ).toBeDefined();
    });
  });

  it('adds itinerary days from duration and lets the operator add a stop to the new day', () => {
    render(<UpdateTourPackageView initialTour={mockTourDraft} isDemo={false} />);

    fireEvent.change(screen.getByLabelText(/Thời lượng \(ngày\)/i), { target: { value: '2' } });

    expect(screen.getByText('Ngày 2')).toBeDefined();
    fireEvent.click(screen.getAllByRole('button', { name: /Thêm điểm dừng/i })[1]);

    expect(screen.getAllByText('Điểm dừng 1')).toHaveLength(2);
  });

  it('removes extra itinerary days when duration is reduced', () => {
    render(<UpdateTourPackageView initialTour={mockTourDraft} isDemo={false} />);

    fireEvent.change(screen.getByLabelText(/Thời lượng \(ngày\)/i), { target: { value: '2' } });
    expect(screen.getByText('Ngày 2')).toBeDefined();

    fireEvent.change(screen.getByLabelText(/Thời lượng \(ngày\)/i), { target: { value: '1' } });
    expect(screen.queryByText('Ngày 2')).toBeNull();
  });

  describe('Demo Mode (?demo=1 continuity)', () => {
    beforeEach(() => {
      process.env.NEXT_PUBLIC_ENABLE_DEMO_FIXTURES = 'true';
    });

    it('preserves demo=1 on back links when isDemo is true', () => {
      render(<UpdateTourPackageView initialTour={mockTourDraft} isDemo={true} />);

      const backLinks = screen.getAllByRole('link', { name: /Quay lại danh sách|Quay lại/i });
      for (const link of backLinks) {
        expect(link.getAttribute('href')).toBe('/partner/tours?demo=1');
      }
    });

    it('keeps back links clean when isDemo is false', () => {
      render(<UpdateTourPackageView initialTour={mockTourDraft} isDemo={false} />);

      const backLinks = screen.getAllByRole('link', { name: /Quay lại danh sách|Quay lại/i });
      for (const link of backLinks) {
        expect(link.getAttribute('href')).toBe('/partner/tours');
      }
    });

    it('preserves demo=1 on router.push when clicking Gửi xét duyệt in demo mode', () => {
      render(<UpdateTourPackageView initialTour={mockTourDraft} isDemo={true} />);

      const submitBtn = screen.getByRole('button', { name: /Gửi xét duyệt/i });
      fireEvent.click(submitBtn);

      expect(mocks.push).toHaveBeenCalledWith(`/partner/tours/${mockTourDraft.id}/submit?demo=1`);
    });

    it('preserves demo=1 on router.push after saving changes in demo mode', async () => {
      render(<UpdateTourPackageView initialTour={mockTourDraft} isDemo={true} />);

      const saveBtn = screen.getByRole('button', { name: /Lưu thay đổi/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(mocks.push).toHaveBeenCalledWith('/partner/tours?demo=1');
      });
    });
  });

  it('enforces read-only mode for Inactive tours and opens preview + add-departure modals', () => {
    const { unmount } = render(
      <UpdateTourPackageView initialTour={{ ...mockTourDraft, status: 'Inactive' }} isDemo={false} />,
    );
    expect(screen.getAllByText(/Ngừng hoạt động/i).length).toBeGreaterThanOrEqual(2);
    expect((screen.getByLabelText(/Tên gói tour/i) as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /Lưu thay đổi/i })).toBeNull();
    unmount();

    render(<UpdateTourPackageView initialTour={{ ...mockTourDraft, status: 'Published' }} isDemo={false} />);
    fireEvent.click(screen.getByRole('button', { name: /Xem trước/i }));
    expect(screen.getByRole('dialog', { name: /Xem trước hiển thị trên trang Du khách/i })).toBeDefined();
    fireEvent.click(screen.getAllByRole('button', { name: /Đóng xem trước/i })[0]);

    fireEvent.click(screen.getByRole('button', { name: /^\+ Mở bán đợt mới$/i }));
    expect(screen.getByRole('dialog', { name: /Mở bán đợt khởi hành mới/i })).toBeDefined();
  });

  it('asks for review of a future departure before cloning an approved tour with only past dates', () => {
    const pastTour: TourPackageDto = {
      ...mockTourDraft,
      status: 'Approved',
      schedules: mockTourDraft.schedules.map((schedule) => ({
        ...schedule,
        departureDate: '2020-01-01',
        returnDate: '2020-01-02',
      })),
    };
    const { container } = render(<UpdateTourPackageView initialTour={pastTour} isDemo={false} />);

    fireEvent.click(screen.getByRole('button', { name: /Lưu thành bản nháp mới/i }));

    expect(screen.getByText(/Hệ thống vừa thêm ngày đi mới để bạn kiểm tra/i)).toBeTruthy();
    expect((container.querySelector<HTMLInputElement>('input[type="date"]')?.value ?? '') > '2020-01-01').toBe(true);
  });

  it('clears action=add-departure from the URL when AddDepartureModal closes', () => {
    window.history.replaceState(null, '', '/partner/tours/tour-ba-na/edit?action=add-departure&demo=1');
    render(
      <UpdateTourPackageView
        initialTour={{ ...mockTourDraft, status: 'Approved' }}
        isDemo={true}
        initialOpenAddDeparture={true}
      />,
    );

    expect(screen.getByRole('dialog', { name: /Mở bán đợt khởi hành mới/i })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Đóng hộp thoại/i }));

    expect(window.location.search).toBe('?demo=1');
  });

  it('renders clickable version history links and deposit setup state', () => {
    const tourWithHistory: TourPackageDto = {
      ...mockTourDraft,
      id: 'tour-v2',
      version: 2,
      status: 'Approved',
      allowDeposit: true,
      depositPercent: 30,
      balanceDueDaysBeforeDeparture: 7,
      versions: [
        { tourId: 'tour-v2', versionNo: 2, status: 'Approved', createdAtUtc: '2026-10-20T00:00:00Z' },
        { tourId: 'tour-v1', versionNo: 1, status: 'Inactive', createdAtUtc: '2026-10-10T00:00:00Z' },
      ],
    };

    render(<UpdateTourPackageView initialTour={tourWithHistory} isDemo={false} />);

    expect(screen.getByText('v2 · Đã duyệt')).toBeDefined();
    expect(screen.getByText('v1 · Đã lưu trữ')).toBeDefined();
    expect(screen.getByText(/10\/10\/2026/)).toBeDefined();
    const reviewLink = screen.getByRole('link', { name: 'Xem lại' });
    expect(reviewLink.getAttribute('href')).toBe('/partner/tours/tour-v1/edit');
    expect((screen.getByLabelText(/Tỉ lệ đặt cọc/i) as HTMLInputElement).value).toBe('30');
    expect((screen.getByLabelText(/Hạn tất toán trước khởi hành/i) as HTMLInputElement).value).toBe('7');
  });

  it('shows travel-time warnings inline on the affected leg and clears stale warnings when itinerary time is fixed', async () => {
    mocks.evaluateItineraryWarningsPreview.mockResolvedValue([]);

    const tourWithTravelWarning: TourPackageDto = {
      ...mockTourDraft,
      transportMode: 'Car',
      itinerary: [
        {
          dayNo: 1,
          activities: [
            { id: '1-1', time: '08:00', poiId: 11, poiName: 'Bà Nà Hills', stayDurationMinutes: 60, transport: '', transportModeToNext: null },
            { id: '1-2', time: '09:15', poiId: 12, poiName: 'Chợ Hàn', stayDurationMinutes: 60, transport: '', transportModeToNext: null },
          ],
        },
      ],
      warnings: [
        {
          code: 'insufficient_travel_time',
          dayNo: 1,
          sequenceNo: 1,
          targetSequenceNo: 2,
          fromPoiName: 'Bà Nà Hills',
          toPoiName: 'Chợ Hàn',
          transportMode: 'Car',
          requiredTravelMinutes: 120,
          availableMinutes: 15,
          shortfallMinutes: 105,
        },
      ],
    };

    render(<UpdateTourPackageView initialTour={tourWithTravelWarning} isDemo={false} />);

    // Both readiness summary and inline leg banner show the Vietnamese shortfall message.
    const matches = screen.getAllByText(/Bà Nà Hills → Chợ Hàn cần khoảng 120 phút di chuyển.*Thiếu 105 phút/);
    expect(matches.length).toBeGreaterThanOrEqual(2);

    // Fix stop 2 start time to 11:30 -> live preview clears the warning.
    fireEvent.change(screen.getByLabelText(/Giờ bắt đầu điểm dừng 2/i), { target: { value: '11:30' } });

    await waitFor(
      () => {
        expect(mocks.evaluateItineraryWarningsPreview).toHaveBeenCalledTimes(1);
        expect(screen.queryByText(/Thiếu 105 phút/)).toBeNull();
      },
      { timeout: 2500 },
    );
  });

  it('disables TourDepositFields on Approved tours with a Vietnamese helper note (A-05)', async () => {
    const approvedWithDeposit: TourPackageDto = {
      ...approvedTourBase,
      allowDeposit: true,
      depositPercent: 30,
      balanceDueDaysBeforeDeparture: 7,
    };
    mocks.createOrResumeDraftVersion.mockResolvedValue(draftFor(approvedWithDeposit));

    render(<UpdateTourPackageView initialTour={approvedWithDeposit} isDemo={false} />);
    await waitFor(() => expect(mocks.createOrResumeDraftVersion).toHaveBeenCalledTimes(1));

    expect(screen.getByText(/Cài đặt đặt cọc giữ nguyên từ phiên bản đang hoạt động/i)).toBeDefined();
    expect((screen.getByRole('button', { name: /Thu 100% khi đặt chỗ/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Cho phép đặt cọc giữ chỗ/i }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText(/Tỉ lệ đặt cọc/i) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText(/Hạn tất toán trước khởi hành/i) as HTMLInputElement).disabled).toBe(true);
  });

  it('syncs transportMode and resets savedSnapshot on draft load so isDirty stays false until edited (A-11)', async () => {
    const liveWithCar: TourPackageDto = { ...approvedTourBase, transportMode: 'Car' };
    const loadedDraft = draftFor(liveWithCar, {
      title: 'Tên đã lưu trước đó trong bản nháp',
      transportMode: 'Motorbike',
    });
    mocks.createOrResumeDraftVersion.mockResolvedValue(loadedDraft);
    mocks.submitDraftVersion.mockResolvedValue({ status: 'SUCCESS', data: { ...loadedDraft, status: 'PendingReview' } });

    render(<UpdateTourPackageView initialTour={liveWithCar} isDemo={false} />);

    await waitFor(() => {
      expect((screen.getByLabelText(/Phương tiện di chuyển chính của tour/i) as HTMLSelectElement).value).toBe('Motorbike');
    });

    // Submitting right after mount must NOT treat the loaded draft differences as unsaved dirty edits.
    fireEvent.click(screen.getByRole('button', { name: /Gửi xét duyệt/i }));
    await waitFor(() => expect(mocks.submitDraftVersion).toHaveBeenCalledTimes(1));
    expect(mocks.saveDraftVersion).not.toHaveBeenCalled();
  });

  it('shows Vietnamese labels, accurate PendingReview description, Staff wording, and today departure badge (A-12)', async () => {
    const approvedWithMixedSchedules: TourPackageDto = {
      ...approvedTourBase,
      schedules: [
        {
          id: 'sch-today',
          departureDate: '2026-11-01', // matches fake system time today
          returnDate: '2026-11-01',
          totalCapacity: 20,
          reservedCapacity: 5,
          status: 'Scheduled',
          isCompleted: false,
        },
        {
          id: 'sch-done',
          departureDate: '2026-10-10',
          returnDate: '2026-10-10',
          totalCapacity: 20,
          reservedCapacity: 10,
          status: 'Completed',
          isCompleted: true,
        },
        {
          id: 'sch-cancelled',
          departureDate: '2026-10-12',
          returnDate: '2026-10-12',
          totalCapacity: 20,
          reservedCapacity: 0,
          status: 'Cancelled',
          isCompleted: false,
        },
        {
          id: 'sch-future',
          departureDate: '2026-11-20',
          returnDate: '2026-11-20',
          totalCapacity: 30,
          reservedCapacity: 12,
          status: 'Scheduled',
          isCompleted: false,
        },
      ],
    };
    const pendingDraft = draftFor(approvedWithMixedSchedules, { status: 'PendingReview' });
    mocks.createOrResumeDraftVersion.mockResolvedValue(pendingDraft);

    const { container } = render(<UpdateTourPackageView initialTour={approvedWithMixedSchedules} isDemo={false} />);

    await waitFor(() => expect(screen.getByText('Đang chờ nhân viên kiểm duyệt')).toBeDefined());
    expect(screen.queryByText('Bản nháp đang chỉnh sửa')).toBeNull();
    expect(screen.queryByText('Approved')).toBeNull();
    expect(screen.queryByText('PendingReview')).toBeNull();
    expect(container.textContent).not.toContain('Quản trị viên');
    expect(screen.getByText(/gửi tới Nhân viên kiểm duyệt/i)).toBeDefined();

    // Historical schedules section must NOT mislabel today's Scheduled departure as "Đã hủy".
    expect(screen.getByText('Khởi hành hôm nay')).toBeDefined();
    expect(screen.getByText('Đã hoàn thành')).toBeDefined();
    expect(screen.getAllByText('Đã hủy')).toHaveLength(1);
    // Live bookings banner and schedule badge reflect reconciled reservedCapacity (5 + 10 + 0 + 12 = 27).
    expect(screen.getByText(/27 chỗ đã xác nhận đặt chỗ/i)).toBeDefined();
    expect(screen.getByText('Đã bán: 12')).toBeDefined();
  });

  it('shows Hủy chuyến button for persisted upcoming Scheduled departures on Approved tours and opens cancel modal', async () => {
    const approvedWithNumericIds: TourPackageDto = {
      ...approvedTourBase,
      id: '42',
      schedules: [
        {
          id: '901',
          departureDate: '2026-12-20',
          returnDate: '2026-12-21',
          totalCapacity: 20,
          reservedCapacity: 4,
          status: 'Scheduled',
          isCompleted: false,
        },
      ],
    };
    mocks.createOrResumeDraftVersion.mockResolvedValue(draftFor(approvedWithNumericIds));

    render(<UpdateTourPackageView initialTour={approvedWithNumericIds} isDemo={false} />);
    await waitFor(() => expect(mocks.createOrResumeDraftVersion).toHaveBeenCalledTimes(1));

    const cancelBtn = screen.getByRole('button', { name: 'Hủy chuyến khởi hành 2026-12-20' });
    fireEvent.click(cancelBtn);

    expect(screen.getByRole('dialog', { name: 'Hủy / Dừng chuyến khởi hành' })).toBeDefined();
  });
});

it('shows the known registration state of published departure schedules separately from publication', async () => {
  const tour: TourPackageDto = {
    ...approvedTourBase,
    status: 'Published',
    schedules: [
      { ...approvedTourBase.schedules[0], id: 'open', departureDate: '2099-01-10', returnDate: '2099-01-10' },
      { ...approvedTourBase.schedules[0], id: 'full', departureDate: '2099-01-11', returnDate: '2099-01-11', reservedCapacity: 30 },
      { ...approvedTourBase.schedules[0], id: 'closed', departureDate: '2099-01-12', returnDate: '2099-01-12', registrationDeadlineDate: '2000-01-01' },
    ],
  };
  mocks.createOrResumeDraftVersion.mockResolvedValue(draftFor(tour));
  render(<UpdateTourPackageView initialTour={tour} isDemo={false} />);
  await waitFor(() => expect(screen.getByText('Còn chỗ · Chưa đến hạn đóng đăng ký')).toBeTruthy());
  expect(screen.getByText('Hết chỗ')).toBeTruthy();
  expect(screen.getByText('Đã đóng đăng ký')).toBeTruthy();
});
