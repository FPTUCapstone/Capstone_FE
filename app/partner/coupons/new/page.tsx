'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { PartnerWorkspaceLayout } from '@/features/operator/common/components/PartnerWorkspaceLayout';
import { PageContentContainer } from '@/features/operator/common/components/PageContentContainer';
import { CreateCouponView } from '@/features/operator/coupons/components/CreateCouponView';
import { isCouponDemoAllowedInCurrentEnv } from '@/features/operator/coupons/data/operatorCouponDemoFixtures';
import { getEligibleTours } from '@/features/operator/coupons/services/operatorCouponService';
import type { EligibleTourDto } from '@/features/operator/coupons/types/couponLifecycle';
import { couponVi as couponEn } from '@/features/operator/coupons/resources/vi';

function CreateCouponContent() {
  const searchParams = useSearchParams();
  const isDemoParam = searchParams.get('demo') === '1';
  const isDemo = isDemoParam && isCouponDemoAllowedInCurrentEnv();
  const { status, context } = useWebSession();

  const isAuthorizedOperator =
    status === 'authenticated' &&
    context !== null &&
    context.role === 'TourOperator' &&
    context.status === 'Active' &&
    context.applicationStatus === 'Approved' &&
    !context.applicationUnresolved;
  const actorUserId = isAuthorizedOperator ? context.userId : undefined;

  const [eligibleTours, setEligibleTours] = useState<EligibleTourDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === 'restoring') return;
    let isMounted = true;
    async function load() {
      setLoading(true);
      try {
        if (isDemo && actorUserId === undefined) {
          if (isMounted) setEligibleTours([]);
          return;
        }
        const res = await getEligibleTours({
          allowDemo: isDemo,
          currentUserId: actorUserId,
        });
        if (isMounted && res.data) {
          setEligibleTours(res.data);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    load();
    return () => {
      isMounted = false;
    };
  }, [isDemo, status, actorUserId]);

  const isLoading = status === 'restoring' || loading;

  return (
    <PartnerWorkspaceLayout activeTab="coupons" isDemo={isDemo}>
      <PageContentContainer>
        {isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500 shadow-xs">
            <span className="material-symbols-outlined animate-spin text-[32px] text-[#174B4A]">
              progress_activity
            </span>
            <p className="mt-2 text-xs font-bold">{couponEn.page.loadingForm}</p>
          </div>
        ) : (
          <CreateCouponView
            eligibleTours={eligibleTours}
            currentUserId={actorUserId}
            isDemo={isDemo}
          />
        )}
      </PageContentContainer>
    </PartnerWorkspaceLayout>
  );
}

export default function CreateCouponPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] p-8 text-center text-xs text-slate-500">
          {couponEn.page.loadingDefault}
        </div>
      }
    >
      <CreateCouponContent />
    </Suspense>
  );
}
