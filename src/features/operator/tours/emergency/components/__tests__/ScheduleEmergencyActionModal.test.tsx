import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  EmergencyTourActionResponse,
  EmergencyTourImpactResponse,
} from '../../types';
import { ScheduleEmergencyActionModal } from '../ScheduleEmergencyActionModal';

const apiMocks = vi.hoisted(() => ({
  getEmergencyImpact: vi.fn(),
  cancelBeforeDeparture: vi.fn(),
}));

vi.mock('../../operatorEmergencyApi', () => ({
  getEmergencyImpact: apiMocks.getEmergencyImpact,
  cancelBeforeDeparture: apiMocks.cancelBeforeDeparture,
  emergencyStopActive: vi.fn(),
}));

const sampleImpact: EmergencyTourImpactResponse = {
  tourId: 42,
  scheduleId: 901,
  action: 'CancelBeforeDeparture',
  scheduleStatus: 'Scheduled',
  paidBookingCount: 2,
  unpaidBookingCount: 1,
  totalPassengerCount: 5,
  activeSessionCount: 0,
  unusedTicketCount: 5,
  hasUnverifiedSessions: false,
  impactVersion: 'v1',
};

const sampleResult: EmergencyTourActionResponse = {
  operationId: 77,
  tourScheduleId: 901,
  action: 'CancelBeforeDeparture',
  scheduleStatus: 'Cancelled',
  affectedBookingCount: 3,
  refundsSubmitted: 2,
  committedAtUtc: '2026-12-07T09:00:00Z',
};

describe('ScheduleEmergencyActionModal', () => {
  beforeEach(() => {
    apiMocks.getEmergencyImpact.mockReset();
    apiMocks.cancelBeforeDeparture.mockReset();
  });

  it('loads server impact, proceeds to CancelBeforeDepartureForm, confirms, and reports completion', async () => {
    apiMocks.getEmergencyImpact.mockResolvedValue(sampleImpact);
    apiMocks.cancelBeforeDeparture.mockResolvedValue(sampleResult);
    const onCompleted = vi.fn();
    const onClose = vi.fn();

    render(
      <ScheduleEmergencyActionModal
        tourId={42}
        tourTitle="Tour Đà Nẵng 1 ngày"
        scheduleId={901}
        departureDate="2026-12-20"
        onClose={onClose}
        onCompleted={onCompleted}
      />,
    );

    expect(screen.getByRole('dialog')).toBeDefined();
    await waitFor(() => expect(screen.getByText('Hủy trước khởi hành')).toBeDefined());

    fireEvent.click(screen.getByRole('button', { name: /Tiến hành hủy trước khởi hành/i }));

    const detailsInput = await screen.findByPlaceholderText(/Mô tả cụ thể tình hình/i);
    fireEvent.change(detailsInput, { target: { value: 'Bão đổ bộ khu vực Đà Nẵng' } });

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận hủy trước khởi hành/i }));
    const confirmBtn = await screen.findByRole('button', { name: /Đồng ý hủy/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => expect(onCompleted).toHaveBeenCalledWith(sampleResult));
    expect(screen.getByText('Đã hủy lịch khởi hành thành công')).toBeDefined();
    expect(screen.getByText(/Đã tạo 2 yêu cầu hoàn tiền/)).toBeDefined();
  });
});
