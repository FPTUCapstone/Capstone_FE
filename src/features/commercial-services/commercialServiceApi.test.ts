import { describe, expect, it } from 'vitest';

import {
  calculateVehicleBillingDays,
  clearBookingIdempotencyKey,
  CommercialServiceApiError,
  getOrCreateBookingIdempotencyKey,
  isAvailabilityUnavailableError,
  isValidContactEmail,
  isValidContactPhone,
} from './commercialServiceApi';

describe('commercialServiceApi helpers', () => {
  it('rounds vehicle rental duration up to whole billing days', () => {
    expect(calculateVehicleBillingDays('2026-12-05T00:00:00Z', '2026-12-05T14:00:00Z')).toBe(1);
    expect(calculateVehicleBillingDays('2026-12-05T00:00:00Z', '2026-12-06T00:00:00Z')).toBe(1);
    expect(calculateVehicleBillingDays('2026-12-05T00:00:00Z', '2026-12-06T01:00:00Z')).toBe(2);
    expect(calculateVehicleBillingDays('2026-12-05T00:00:00Z', null)).toBe(1);
  });

  it('validates contact phone and email consistently with backend rules', () => {
    expect(isValidContactPhone('0905123456')).toBe(true);
    expect(isValidContactPhone('+84 905-123-456')).toBe(true);
    expect(isValidContactPhone('abc')).toBe(false);
    expect(isValidContactPhone('12345')).toBe(false);

    expect(isValidContactEmail('traveler@example.com')).toBe(true);
    expect(isValidContactEmail('abc')).toBe(false);
  });

  it('persists the same idempotency key for identical payloads and rotates when payload changes', () => {
    const payload = {
      serviceId: 10,
      startsAt: '2026-12-05T01:00:00Z',
      endsAt: '2026-12-05T13:00:00Z',
      quantity: 1,
      contactName: 'Nguyen Van A',
      contactPhone: '0905123456',
      contactEmail: 'a@example.com',
    };
    const first = getOrCreateBookingIdempotencyKey(42, payload);
    const second = getOrCreateBookingIdempotencyKey(42, payload);
    const changed = getOrCreateBookingIdempotencyKey(42, { ...payload, quantity: 2 });

    expect(second.key).toBe(first.key);
    expect(changed.key).not.toBe(first.key);

    clearBookingIdempotencyKey(first.storageKey);
    clearBookingIdempotencyKey(changed.storageKey);
  });

  it('classifies MSG75 and 404 provider-unavailable availability errors as unavailable', () => {
    expect(
      isAvailabilityUnavailableError(
        new CommercialServiceApiError('Not found', 404, 'ServiceProviderRequest.NotFound')
      )
    ).toBe(true);
    expect(
      isAvailabilityUnavailableError(new CommercialServiceApiError('Closed', 409, 'MSG75'))
    ).toBe(true);
    expect(
      isAvailabilityUnavailableError(new CommercialServiceApiError('Server error', 500, null))
    ).toBe(false);
    expect(isAvailabilityUnavailableError(new Error('network'))).toBe(false);
  });
});
