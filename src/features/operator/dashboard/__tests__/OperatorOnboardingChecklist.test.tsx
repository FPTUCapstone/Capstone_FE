import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';

import { OperatorOnboardingChecklist } from '../OperatorOnboardingChecklist';
import { getChannel } from '@/features/operator/payment-settings/paymentChannelService';
import { getOperatorTours } from '@/features/operator/tours/services/operatorTourService';
import type { ChannelStatus, PaymentChannel } from '@/features/operator/payment-settings/paymentChannel';
import type { TourPackageDto } from '@/features/operator/tours/types/tourLifecycle';

vi.mock('@/features/operator/payment-settings/paymentChannelService', () => ({ getChannel: vi.fn() }));
vi.mock('@/features/operator/tours/services/operatorTourService', () => ({ getOperatorTours: vi.fn() }));

function channel(status: ChannelStatus): PaymentChannel {
  return {
    channelId: status === 'NotConnected' ? null : 7,
    status,
    channelVersion: null,
    beneficiaryAccountNumberMasked: null,
    beneficiaryAccountName: null,
    beneficiaryBankCode: null,
    webhookRegisteredAt: null,
    connectedAt: null,
    lastVerifiedAt: null,
    allowedActions: [],
  };
}

function tours(...statuses: TourPackageDto['status'][]) {
  return {
    status: 'SUCCESS' as const,
    isDemo: false,
    data: statuses.map((status, index) => ({ id: String(index + 1), status }) as TourPackageDto),
  };
}

function arrange(status: ChannelStatus, ...tourStatuses: TourPackageDto['status'][]) {
  vi.mocked(getChannel).mockResolvedValue(channel(status));
  vi.mocked(getOperatorTours).mockResolvedValue(tours(...tourStatuses));
}

function step(name: RegExp) {
  return screen.getByRole('listitem', { name });
}

beforeEach(() => vi.clearAllMocks());

describe('TM-242 Operator onboarding checklist', () => {
  it('shows a new operator all four steps and points to connecting payOS first', async () => {
    arrange('NotConnected');
    render(<OperatorOnboardingChecklist />);

    expect(await screen.findByRole('heading', { name: 'Bắt đầu nhận khách trên TripMate' })).toBeDefined();
    expect(screen.getByText('Đã xong 0/4 bước')).toBeDefined();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);

    const payos = step(/Kết nối kênh thanh toán payOS/);
    expect(payos.getAttribute('aria-current')).toBe('step');
    expect(within(payos).getByText('Chưa kết nối')).toBeDefined();
    expect(within(payos).getByRole('link', { name: 'Kết nối payOS' }).getAttribute('href')).toBe('/partner/payment-settings');

    const create = step(/Tạo gói tour đầu tiên/);
    expect(within(create).getByRole('link', { name: 'Tạo gói tour' }).getAttribute('href')).toBe('/partner/tours/new');
    expect(within(create).getByText('Chưa xong')).toBeDefined();
  });

  it('keeps payOS as the current step while the channel awaits verification, since it gates submission', async () => {
    arrange('PendingVerification', 'Draft');
    render(<OperatorOnboardingChecklist />);

    expect(await screen.findByText('Đã xong 1/4 bước')).toBeDefined();
    const payos = step(/Kết nối kênh thanh toán payOS/);
    expect(payos.getAttribute('aria-current')).toBe('step');
    expect(within(payos).getByText('Chờ xác minh')).toBeDefined();

    const create = step(/Tạo gói tour đầu tiên/);
    expect(within(create).getByText('Đã xong')).toBeDefined();
    expect(within(create).queryByRole('link')).toBeNull();

    const submit = step(/Gửi tour để xét duyệt/);
    expect(submit.getAttribute('aria-current')).toBeNull();
    expect(within(submit).getByRole('link', { name: 'Mở danh sách tour' }).getAttribute('href')).toBe('/partner/tours');
  });

  it('treats a rejected tour as submitted but not yet approved', async () => {
    arrange('Ready', 'Rejected');
    render(<OperatorOnboardingChecklist />);

    expect(await screen.findByText('Đã xong 3/4 bước')).toBeDefined();
    const approved = step(/Có tour được duyệt/);
    expect(approved.getAttribute('aria-current')).toBe('step');
    expect(within(approved).getByText('Chưa xong')).toBeDefined();
  });

  it('stays hidden once every step is done', async () => {
    arrange('Ready', 'Draft', 'Published');
    render(<OperatorOnboardingChecklist />);

    await waitFor(() => expect(getOperatorTours).toHaveBeenCalled());
    await waitFor(() => expect(getChannel).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Bắt đầu nhận khách trên TripMate' })).toBeNull();
  });

  it('stays hidden when the status cannot be loaded, without blocking the dashboard', async () => {
    vi.mocked(getChannel).mockRejectedValue(new Error('offline'));
    vi.mocked(getOperatorTours).mockResolvedValue(tours());
    render(<OperatorOnboardingChecklist />);

    await waitFor(() => expect(getChannel).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Bắt đầu nhận khách trên TripMate' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('stays hidden when the tour list result is not a success, rather than claiming no tours', async () => {
    vi.mocked(getChannel).mockResolvedValue(channel('NotConnected'));
    vi.mocked(getOperatorTours).mockResolvedValue({ status: 'ERROR', message: 'down' });
    render(<OperatorOnboardingChecklist />);

    await waitFor(() => expect(getOperatorTours).toHaveBeenCalled());
    await Promise.resolve();
    expect(screen.queryByRole('heading', { name: 'Bắt đầu nhận khách trên TripMate' })).toBeNull();
  });
});
