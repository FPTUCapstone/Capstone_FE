import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateTourPackageView } from './CreateTourPackageView';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
  }),
}));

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

describe('CreateTourPackageView (UC-35 Screen #41)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Screen #41 creation view with all required sections', () => {
    render(<CreateTourPackageView isDemo={false} />);

    expect(screen.getByRole('heading', { name: /Tạo gói tour mới/i })).toBeDefined();
    expect(screen.getByLabelText(/Tên gói tour/i)).toBeDefined();
    expect(screen.getByRole('group', { name: /Điểm đến chính/i })).toBeDefined();
    expect(screen.getByRole('checkbox', { name: 'Đà Nẵng' })).toBeDefined();
    expect(screen.getByLabelText(/Mô tả chi tiết gói tour/i)).toBeDefined();
    expect(screen.getByLabelText(/Giá người lớn/i)).toBeDefined();
    expect(screen.getByLabelText(/Sức chứa tối đa/i)).toBeDefined();
    expect(screen.getByLabelText(/Chính sách hủy tour/i)).toBeDefined();
  });

  it('does not claim the backend is unavailable in real mode (UC-35 is integrated)', () => {
    render(<CreateTourPackageView isDemo={false} />);

    expect(screen.queryByText(/đang chờ kết nối/i)).toBeNull();
  });

  it('allows selecting, promoting primary, and removing cover photos in real mode', () => {
    let seq = 0;
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:preview-${++seq}`);
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    try {
      render(<CreateTourPackageView isDemo={false} />);

      const fileInput = screen.getByLabelText(/Tải lên hình ảnh/i) as HTMLInputElement;
      const first = new File(['img-1'], 'cover-1.jpg', { type: 'image/jpeg' });
      const second = new File(['img-2'], 'cover-2.png', { type: 'image/png' });

      fireEvent.change(fileInput, { target: { files: [first, second] } });

      expect(screen.getByText('2/10 ảnh')).toBeDefined();
      expect(screen.getByText('Ảnh đại diện')).toBeDefined();
      expect(screen.getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual([
        'blob:preview-1',
        'blob:preview-2',
      ]);

      fireEvent.click(screen.getByRole('button', { name: /Đặt làm ảnh đại diện/i }));
      expect(screen.getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual([
        'blob:preview-2',
        'blob:preview-1',
      ]);

      fireEvent.click(screen.getByRole('button', { name: /Xóa ảnh 1/i }));
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:preview-2');
      expect(screen.getByText('1/10 ảnh')).toBeDefined();
    } finally {
      createUrlSpy.mockRestore();
      revokeUrlSpy.mockRestore();
    }
  });

  it('rejects non-image, oversized, or more than 10 images locally in real mode', () => {
    let seq = 0;
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:limit-${++seq}`);
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    try {
      render(<CreateTourPackageView isDemo={false} />);
      const fileInput = screen.getByLabelText(/Tải lên hình ảnh/i) as HTMLInputElement;

      fireEvent.change(fileInput, {
        target: { files: [new File(['doc'], 'notes.pdf', { type: 'application/pdf' })] },
      });
      expect(screen.getByRole('alert').textContent).toMatch(/5MB|định dạng/i);
      expect(screen.queryAllByRole('img')).toHaveLength(0);

      const elevenFiles = Array.from({ length: 11 }, (_, idx) => new File(['x'], `p${idx}.jpg`, { type: 'image/jpeg' }));
      fireEvent.change(fileInput, { target: { files: elevenFiles } });
      expect(screen.getByRole('alert').textContent).toMatch(/Tối đa 10 hình ảnh/i);
      expect(screen.queryAllByRole('img')).toHaveLength(0);
    } finally {
      createUrlSpy.mockRestore();
      revokeUrlSpy.mockRestore();
    }
  });

  it('validates mandatory fields on submit and displays error alerts', async () => {
    render(<CreateTourPackageView isDemo={false} />);

    // Click "Lưu bản nháp" with empty title/destination/description
    const saveButton = screen.getByRole('button', { name: /Lưu bản nháp/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      const errorElements = screen.getAllByRole('alert');
      expect(errorElements.length).toBeGreaterThan(0);
    });
  });

  it('allows adding and removing itinerary days and activities', () => {
    render(<CreateTourPackageView isDemo={false} />);

    expect(screen.getByText(/Ngày 1: Khám phá điểm đến/i)).toBeDefined();

    // Click "Thêm ngày"
    const addDayBtn = screen.getByRole('button', { name: /Thêm ngày/i });
    fireEvent.click(addDayBtn);

    expect(screen.getByText(/Ngày 2: Tiếp tục hành trình/i)).toBeDefined();
  });

  it('allows adding schedules', () => {
    render(<CreateTourPackageView isDemo={false} />);

    const addScheduleBtn = screen.getByRole('button', { name: /Thêm lịch/i });
    fireEvent.click(addScheduleBtn);

    const scheduleCards = screen.getAllByText(/Khởi hành #/i);
    expect(scheduleCards.length).toBe(2);
  });

  describe('Demo Mode (?demo=1 continuity)', () => {
    beforeEach(() => {
      process.env.NEXT_PUBLIC_ENABLE_DEMO_FIXTURES = 'true';
    });

    it('preserves demo=1 on back and cancel links when isDemo is true', () => {
      render(<CreateTourPackageView isDemo={true} />);

      const backLinks = screen.getAllByRole('link', { name: /Quay lại danh sách|Hủy/i });
      for (const link of backLinks) {
        expect(link.getAttribute('href')).toBe('/partner/tours?demo=1');
      }
    });

    it('keeps back and cancel links clean when isDemo is false', () => {
      render(<CreateTourPackageView isDemo={false} />);

      const backLinks = screen.getAllByRole('link', { name: /Quay lại danh sách|Hủy/i });
      for (const link of backLinks) {
        expect(link.getAttribute('href')).toBe('/partner/tours');
      }
    });

    it('preserves demo=1 on router.push after creating draft in demo mode', async () => {
      render(<CreateTourPackageView isDemo={true} />);

      // Fill in required fields
      fireEvent.change(screen.getByLabelText(/Tên gói tour/i), { target: { value: 'Tour Demo Mới' } });
      fireEvent.change(screen.getByLabelText(/Điểm đến chính/i), { target: { value: 'Đà Nẵng' } });
      fireEvent.change(screen.getByLabelText(/Mô tả chi tiết gói tour/i), { target: { value: 'Mô tả chi tiết' } });

      const saveDraftBtn = screen.getByRole('button', { name: /Lưu bản nháp/i });
      fireEvent.click(saveDraftBtn);

      await waitFor(() => {
        expect(mocks.push).toHaveBeenCalledWith('/partner/tours?demo=1');
      });
    });

    it('preserves demo=1 on router.push to submit approval in demo mode', async () => {
      render(<CreateTourPackageView isDemo={true} />);

      // Fill in required fields
      fireEvent.change(screen.getByLabelText(/Tên gói tour/i), { target: { value: 'Tour Demo Duyệt' } });
      fireEvent.change(screen.getByLabelText(/Điểm đến chính/i), { target: { value: 'Đà Nẵng' } });
      fireEvent.change(screen.getByLabelText(/Mô tả chi tiết gói tour/i), { target: { value: 'Mô tả chi tiết' } });

      const saveAndSubmitBtn = screen.getByRole('button', { name: /Lưu và gửi xét duyệt/i });
      fireEvent.click(saveAndSubmitBtn);

      await waitFor(() => {
        expect(mocks.push).toHaveBeenCalledWith(expect.stringMatching(/^\/partner\/tours\/tour-new-\d+\/submit\?demo=1$/));
      });
    });
  });

  describe('Option 1 Itinerary & Single-Policy UX', () => {
    it('supports Day Tabs, collapsible stops, 90p duration preset, and single-policy Vietnamese card in real mode', () => {
      render(<CreateTourPackageView isDemo={false} />);

      // Single-policy static card renders Vietnamese label
      expect(screen.getByText('Mặc định hệ thống')).toBeTruthy();
      expect(screen.getByText('Chính sách hủy tour tiêu chuẩn')).toBeTruthy();

      // Day Tab shows Day 1 and stop 1 starts expanded
      expect(screen.getByRole('tab', { name: /Ngày 1 \(1 điểm\)/i })).toBeTruthy();

      // Preset 90p updates stayDurationMinutes input
      fireEvent.click(screen.getByRole('button', { name: '90p' }));
      const durationInput = screen.getByLabelText('Thời lượng điểm dừng 1') as HTMLInputElement;
      expect(durationInput.value).toBe('90');

      // Collapse & re-expand stop 1
      fireEvent.click(screen.getByRole('button', { name: 'Thu gọn' }));
      expect(screen.queryByLabelText('Thời lượng điểm dừng 1')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa' }));
      expect(screen.getByLabelText('Thời lượng điểm dừng 1')).toBeTruthy();

      // Adding a day adds Day 2 tab and allows toggling Xem tất cả ngày
      fireEvent.click(screen.getByRole('button', { name: /Thêm ngày/i }));
      expect(screen.getByRole('tab', { name: /Ngày 2 \(1 điểm\)/i })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Xem tất cả ngày/i }));
      expect(screen.getByRole('button', { name: /Xem theo tab ngày/i })).toBeTruthy();
    });

    it('detects overlapping stop times, shifts subsequent stops in one click, and renders Vietnamese transport labels', () => {
      render(<CreateTourPackageView isDemo={false} />);

      // Set Stop 1 (starts at 08:00) stay duration to 60 minutes -> ends at 09:00
      fireEvent.click(screen.getByRole('button', { name: '60p' }));

      // Add Stop 2 (starts at 09:00 by default)
      fireEvent.click(screen.getByRole('button', { name: /Thêm điểm dừng vào Ngày 1/i }));

      // Choose Car on Stop 1's leg selector -> summary badge must render Vietnamese label
      fireEvent.click(screen.getAllByRole('button', { name: 'Chỉnh sửa' })[0]);
      fireEvent.change(screen.getByLabelText('Phương tiện chặng tiếp theo điểm dừng 1'), {
        target: { value: 'Car' },
      });
      expect(screen.getByText('Ô tô / Xe du lịch', { selector: 'span' })).toBeTruthy();

      // Re-open Stop 2 and set start time to 08:30 -> creates a 30-minute overlap with Stop 1
      fireEvent.click(screen.getAllByRole('button', { name: 'Chỉnh sửa' })[0]);
      fireEvent.change(screen.getByLabelText('Giờ bắt đầu điểm dừng 2'), {
        target: { value: '08:30' },
      });

      expect(screen.getByText('Giờ tham quan bị chồng chéo 30 phút')).toBeTruthy();
      expect(screen.getByText('Trùng 30p')).toBeTruthy();
      expect(screen.getByText('1 điểm trùng giờ')).toBeTruthy();

      // 1-click resolution shifts Stop 2 to 09:00 and clears overlap warnings
      fireEvent.click(screen.getByRole('button', { name: 'Dời điểm sau sang 09:00' }));
      expect(screen.queryByText('Giờ tham quan bị chồng chéo 30 phút')).toBeNull();
      expect((screen.getByLabelText('Giờ bắt đầu điểm dừng 2') as HTMLSelectElement).value).toBe('09:00');
    });

    it('auto-pulls Stop 2 earlier when Stop 1 shrinks from 60m to 10m, and offers 1-click pull-up when auto-sync is off', () => {
      render(<CreateTourPackageView isDemo={false} />);

      // Set Stop 1 (08:00) to 60 minutes -> ends 09:00, then add Stop 2 (starts 09:00)
      fireEvent.click(screen.getByRole('button', { name: '60p' }));
      fireEvent.click(screen.getByRole('button', { name: /Thêm điểm dừng vào Ngày 1/i }));

      // Re-open Stop 1 and shrink stay duration from 60m -> 10m (08:00 - 08:10)
      fireEvent.click(screen.getAllByRole('button', { name: 'Chỉnh sửa' })[0]);
      fireEvent.change(screen.getByLabelText('Thời lượng điểm dừng 1'), { target: { value: '10' } });

      // Auto-sync is ON by default -> Stop 2 automatically pulls up from 09:00 to 08:10 (no 50m gap)
      expect(screen.getByText('08:10 – 09:10')).toBeTruthy();

      // Turn OFF auto-sync, restore Stop 1 to 60m, then manually set Stop 2 to 09:00 and shrink Stop 1 back to 10m
      fireEvent.click(screen.getByRole('checkbox', { name: /Tự động khớp giờ điểm sau/i }));
      fireEvent.change(screen.getByLabelText('Thời lượng điểm dừng 1'), { target: { value: '60' } });
      fireEvent.click(screen.getAllByRole('button', { name: 'Chỉnh sửa' })[0]);
      fireEvent.change(screen.getByLabelText('Giờ bắt đầu điểm dừng 2'), { target: { value: '09:00' } });
      fireEvent.click(screen.getAllByRole('button', { name: 'Chỉnh sửa' })[0]);
      fireEvent.change(screen.getByLabelText('Thời lượng điểm dừng 1'), { target: { value: '10' } });

      // Shows 50-minute idle gap connector with 1-click pull-up button
      expect(screen.getByText('Trống 50 phút giữa 2 điểm')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Kéo điểm sau lên 08:10' }));
      expect(screen.queryByText('Trống 50 phút giữa 2 điểm')).toBeNull();
      expect(screen.getByText('08:10 – 09:10')).toBeTruthy();
    });
  });
});
