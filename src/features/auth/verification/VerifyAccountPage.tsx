import { VerifyAccountForm } from './VerifyAccountForm';
import { VerificationPageShell } from './VerificationPageShell';

type VerifyAccountPageProps = { deliveryFailed?: boolean; email?: string; flow?: string; returnUrl?: string };

export function VerifyAccountPage({ deliveryFailed, email, flow, returnUrl }: VerifyAccountPageProps) {
  return (
    <VerificationPageShell>
      <VerifyAccountForm email={email} deliveryFailed={deliveryFailed} flow={flow} returnUrl={returnUrl} />
    </VerificationPageShell>
  );
}
