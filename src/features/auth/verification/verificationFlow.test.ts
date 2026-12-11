import { describe, expect, it } from 'vitest';

import {
  isVerificationContinueStep,
  resolveVerificationFlow,
  resolveVerificationReturnUrl,
  verificationContinuePath,
} from './verificationFlow';

describe('resolveVerificationFlow', () => {
  it.each(['operator', 'operator-mobile'] as const)('keeps the supported direct %s flow', (flow) => {
    expect(resolveVerificationFlow({ flow })).toBe(flow);
  });

  it('recovers a supported flow from a Firebase continue URL for the verification route', () => {
    expect(resolveVerificationFlow({
      continueUrl: 'https://tripmate.example/verify-email?flow=operator-mobile',
    })).toBe('operator-mobile');
  });

  it.each([
    undefined,
    'not a URL',
    'https://tripmate.example/sign-in?flow=operator',
    'https://tripmate.example/verify-email?flow=traveler',
  ])('rejects missing or unsupported continue URL %s', (continueUrl) => {
    expect(resolveVerificationFlow({ continueUrl })).toBeUndefined();
  });

  it('prefers a supported direct flow over the nested continue URL', () => {
    expect(resolveVerificationFlow({
      flow: 'operator',
      continueUrl: 'https://tripmate.example/verify-email?flow=operator-mobile',
    })).toBe('operator');
  });
});

describe('TM-245 resolveVerificationReturnUrl', () => {
  it('reads a direct returnUrl', () => {
    expect(resolveVerificationReturnUrl({ returnUrl: '/tours/5/book' })).toBe('/tours/5/book');
  });

  it('reads returnUrl from the Firebase continueUrl of /verify-email', () => {
    expect(
      resolveVerificationReturnUrl({
        continueUrl: 'https://tripmate.example/verify-email?returnUrl=%2Ftours%2F5%2Fbook%3FscheduleId%3D9',
      }),
    ).toBe('/tours/5/book?scheduleId=9');
  });

  it('ignores a continueUrl for another page and unsafe values', () => {
    expect(resolveVerificationReturnUrl({ continueUrl: 'https://tripmate.example/other?returnUrl=%2Ftours' })).toBeNull();
    expect(resolveVerificationReturnUrl({ returnUrl: 'https://evil.example' })).toBeNull();
    expect(resolveVerificationReturnUrl({ continueUrl: 'not a url' })).toBeNull();
    expect(resolveVerificationReturnUrl({})).toBeNull();
  });
});

describe('TM-252 verificationContinuePath', () => {
  it('always marks the link as the continue step of the hosted page', () => {
    expect(verificationContinuePath()).toBe('/verify-email?step=continue');
    expect(verificationContinuePath({ flow: 'operator' })).toBe('/verify-email?flow=operator&step=continue');
    expect(verificationContinuePath({ returnUrl: '/tours/5/book?scheduleId=9' })).toBe(
      '/verify-email?step=continue&returnUrl=%2Ftours%2F5%2Fbook%3FscheduleId%3D9',
    );
    expect(verificationContinuePath({ returnUrl: 'https://evil.example' })).toBe('/verify-email?step=continue');
  });

  it('recognises only the continue step', () => {
    expect(isVerificationContinueStep('continue')).toBe(true);
    expect(isVerificationContinueStep('other')).toBe(false);
    expect(isVerificationContinueStep(undefined)).toBe(false);
  });
});
