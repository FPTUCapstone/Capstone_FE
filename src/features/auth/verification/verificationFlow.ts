import { sanitizeReturnUrl, withReturnUrl } from '@/features/auth/routing/returnUrl';

export type VerificationFlow = 'operator' | 'operator-mobile';

type VerificationFlowInput = {
  flow?: string;
  continueUrl?: string;
};

const CONTINUE_STEP = 'continue';

/**
 * TM-252: where Firebase's hosted action page sends the user after it applied the code.
 * The `step` marker tells that hand-off apart from `/verify-email` opened with nothing.
 */
export function verificationContinuePath({
  flow,
  returnUrl,
}: { flow?: 'operator'; returnUrl?: string } = {}): string {
  const query = flow ? `flow=${flow}&step=${CONTINUE_STEP}` : `step=${CONTINUE_STEP}`;
  return withReturnUrl(`/verify-email?${query}`, returnUrl);
}

export function isVerificationContinueStep(step: string | undefined): boolean {
  return step === CONTINUE_STEP;
}

function asVerificationFlow(value: string | null | undefined): VerificationFlow | undefined {
  return value === 'operator' || value === 'operator-mobile' ? value : undefined;
}

export function resolveVerificationFlow({
  flow,
  continueUrl,
}: VerificationFlowInput): VerificationFlow | undefined {
  const directFlow = asVerificationFlow(flow);
  if (directFlow) return directFlow;
  if (!continueUrl) return undefined;

  try {
    const continued = new URL(continueUrl);
    if (continued.pathname !== '/verify-email') return undefined;
    return asVerificationFlow(continued.searchParams.get('flow'));
  } catch {
    return undefined;
  }
}

type VerificationReturnUrlInput = {
  returnUrl?: string;
  continueUrl?: string;
};

/**
 * TM-245: the Guest's return target for a verification link, read directly or,
 * like {@link resolveVerificationFlow}, from Firebase's `continueUrl` back to
 * `/verify-email`. Only safe in-app paths are returned.
 */
export function resolveVerificationReturnUrl({
  returnUrl,
  continueUrl,
}: VerificationReturnUrlInput): string | null {
  const direct = sanitizeReturnUrl(returnUrl);
  if (direct) return direct;
  if (!continueUrl) return null;

  try {
    const continued = new URL(continueUrl);
    if (continued.pathname !== '/verify-email') return null;
    return sanitizeReturnUrl(continued.searchParams.get('returnUrl'));
  } catch {
    return null;
  }
}
