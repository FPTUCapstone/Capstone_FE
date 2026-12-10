import type { PaymentPolicy } from '../types';
import { record, WorkflowError, workflowRequest } from './workflowClient';

/** TM-231 S2. `depositPercent` is only set on a service that still carries the retired deposit policy. */
export interface PaymentPolicyInfo {
  serviceId: number;
  paymentPolicy: PaymentPolicy;
  depositPercent: number | null;
  channelStatus: string;
  onlinePaymentAvailable: boolean;
}

const POLICIES: readonly PaymentPolicy[] = ['PayAtVenue', 'Full', 'Deposit'];
const base = (serviceId: number | string) => `/api/provider/commercial-services/${encodeURIComponent(String(serviceId))}/payment-policy`;

function parse(value: unknown): PaymentPolicyInfo {
  const data = record(value);
  const percent = data.depositPercent;
  if (!Number.isSafeInteger(data.serviceId) || (data.serviceId as number) <= 0
    || !POLICIES.includes(data.paymentPolicy as PaymentPolicy)
    || (percent !== null && percent !== undefined && (!Number.isSafeInteger(percent) || (percent as number) < 1 || (percent as number) > 99))
    || typeof data.channelStatus !== 'string' || typeof data.onlinePaymentAvailable !== 'boolean') throw new WorkflowError();
  return {
    serviceId: data.serviceId as number,
    paymentPolicy: data.paymentPolicy as PaymentPolicy,
    depositPercent: typeof percent === 'number' ? percent : null,
    channelStatus: data.channelStatus,
    onlinePaymentAvailable: data.onlinePaymentAvailable,
  };
}

export const PaymentPolicyService = {
  async get(serviceId: number | string): Promise<PaymentPolicyInfo> {
    return parse(await workflowRequest(base(serviceId)));
  },
  /** Only PayAtVenue and Full can be chosen: the percentage deposit is retired. */
  async update(serviceId: number | string, paymentPolicy: 'PayAtVenue' | 'Full'): Promise<PaymentPolicyInfo> {
    return parse(await workflowRequest(base(serviceId), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paymentPolicy }),
    }));
  },
};
