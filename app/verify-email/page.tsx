import type { Metadata } from 'next';
import { VerifyEmailHandler } from '@/features/auth/verification/VerifyEmailHandler';
import { VerificationPageShell } from '@/features/auth/verification/VerificationPageShell';
import {
  isVerificationContinueStep,
  resolveVerificationFlow,
  resolveVerificationReturnUrl,
} from '@/features/auth/verification/verificationFlow';
import { OperatorMobileVerifyEmailHandler } from '@/features/operator/application/OperatorMobileVerifyEmailHandler';

export const metadata: Metadata = { title: 'Xác minh email' };

type PageProps = {
  searchParams: Promise<{
    mode?: string;
    oobCode?: string;
    apiKey?: string;
    flow?: string;
    continueUrl?: string;
    returnUrl?: string;
    step?: string;
  }>;
};

export default async function VerifyEmailRoute({ searchParams }: PageProps) {
  const { mode, oobCode, flow, continueUrl, returnUrl, step } = await searchParams;
  const verificationFlow = resolveVerificationFlow({ flow, continueUrl });

  return (
    <VerificationPageShell>
      {verificationFlow === 'operator-mobile' ? (
        <OperatorMobileVerifyEmailHandler mode={mode} oobCode={oobCode} />
      ) : (
        <VerifyEmailHandler
          mode={mode}
          oobCode={oobCode}
          flow={verificationFlow}
          returnUrl={resolveVerificationReturnUrl({ returnUrl, continueUrl }) ?? undefined}
          isContinueStep={isVerificationContinueStep(step)}
        />
      )}
    </VerificationPageShell>
  );
}
