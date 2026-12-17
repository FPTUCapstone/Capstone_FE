import { describe, expect, it } from 'vitest';

import { stayRequestsHref } from '@/features/stays/stayApi';

import { myRequestsHref, parseMyRequestsTab } from './myRequestsHref';

describe('shared "Yêu cầu của tôi" links', () => {
  it('points every service tab to the shared requests page', () => {
    expect(myRequestsHref('stays')).toBe('/services/requests?tab=stays');
    expect(myRequestsHref('Vehicle', 9)).toBe('/services/requests?tab=Vehicle&itineraryId=9');
    expect(myRequestsHref('Restaurant')).toBe('/services/requests?tab=Restaurant');
    expect(myRequestsHref(undefined, undefined, 42)).toBe('/services/requests?booking=42');
    expect(myRequestsHref('Vehicle', 9, 42)).toBe('/services/requests?tab=Vehicle&itineraryId=9&booking=42');
  });

  it('falls back to the stays tab for unknown values', () => {
    expect(parseMyRequestsTab(undefined)).toBe('stays');
    expect(parseMyRequestsTab('all')).toBe('stays');
    expect(parseMyRequestsTab('Vehicle')).toBe('Vehicle');
  });

  it('sends the stay request list to the shared page but keeps detail on /stays/requests', () => {
    expect(stayRequestsHref(9)).toBe('/services/requests?tab=stays&itineraryId=9');
    expect(stayRequestsHref(undefined, 101)).toBe('/stays/requests?requestId=101');
    expect(stayRequestsHref(9, 101)).toBe('/stays/requests?requestId=101&itineraryId=9');
  });
});
