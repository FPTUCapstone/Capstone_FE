import type { Metadata } from "next";

import { PublicSignInPage } from '@/features/public/auth/PublicSignInPage';

export const metadata: Metadata = { title: "Đăng nhập" };

type SignInPageProps = { searchParams: Promise<{ returnUrl?: string; returnTo?: string }> };

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const { returnUrl, returnTo } = await searchParams;
  // TM-245: handed on to registration so a new account can come back to the same page.
  return <PublicSignInPage returnUrl={returnUrl ?? returnTo} />;
}
