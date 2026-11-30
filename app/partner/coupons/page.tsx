'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { PartnerWorkspaceLayout } from '@/features/operator/common/components/PartnerWorkspaceLayout';
import { PageContentContainer } from '@/features/operator/common/components/PageContentContainer';
import { OperatorCouponListView } from '@/features/operator/coupons/components/OperatorCouponListView';
import { getOperatorCoupons } from '@/features/operator/coupons/services/operatorCouponService';
import type { CouponDto } from '@/features/operator/coupons/types/couponLifecycle';
import { couponVi } from '@/features/operator/coupons/resources/vi';

function OperatorCouponsContent() {
  const { status, context } = useWebSession();

  const isAuthorizedOperator =
    status === 'authenticated' &&
      context !== null &&
      context.role === 'TourOperator' &&
      context.status === 'Active' &&
      context.applicationStatus === 'Approved' &&
      !context.applicationUnresolved;
  const actorUserId = isAuthorizedOperator ? context.userId : undefined;

  const [coupons, setCoupons] = useState<CouponDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (status === 'restoring') return;
    let isMounted = true;
    async function load() {
      setLoading(true);
      setErrorMessage(null);
      try {
        if (!isAuthorizedOperator || actorUserId === undefined) {
          if (isMounted) {
            setCoupons([]);
            setErrorMessage(couponVi.list.authorizationRequired);
          }
          return;
        }
        const res = await getOperatorCoupons({ currentUserId: actorUserId });
        if (isMounted) {
          if (res.status === 'SUCCESS' && res.data) setCoupons(res.data);
          else {
            setCoupons([]);
            setErrorMessage(res.message || couponVi.list.loadError);
          }
        }
      } catch {
        if (isMounted) setErrorMessage(couponVi.list.loadError);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    load();
    return () => {
      isMounted = false;
    };
  }, [status, actorUserId, isAuthorizedOperator, retryKey]);

  const isLoading = status === 'restoring' || loading;

  const handleCouponUpdated = (updated: CouponDto) => {
    setCoupons((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  return (
    <PartnerWorkspaceLayout activeTab="coupons">
      <PageContentContainer>
        {!isAuthorizedOperator && status !== 'restoring' ? (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
            {couponVi.list.authorizationRequired}
          </div>
        ) : isLoading ? (
          <div className="rounded-2xl border border-[#DCE2DD] bg-white p-12 text-center text-[#5B6E69] shadow-xs">
            <span className="material-symbols-outlined animate-spin text-[32px] text-[#174B4A]">
              progress_activity
            </span>
            <p className="mt-2 text-xs font-bold">{couponVi.page.loadingList}</p>
          </div>
        ) : errorMessage ? (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900 shadow-xs">
            <p className="text-sm font-bold">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setRetryKey((key) => key + 1)}
              className="mt-3 rounded-xl border border-rose-300 px-4 py-2 text-xs font-bold hover:bg-rose-100 transition"
            >
              {couponVi.list.retry}
            </button>
          </div>
        ) : (
          <OperatorCouponListView
            coupons={coupons}
            currentUserId={actorUserId}
            onCouponUpdated={handleCouponUpdated}
          />
        )}
      </PageContentContainer>
    </PartnerWorkspaceLayout>
  );
}

export default function OperatorCouponsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F5EF] p-8 text-center text-xs text-[#5B6E69]">
          {couponVi.page.loadingDefault}
        </div>
      }
    >
      <OperatorCouponsContent />
    </Suspense>
  );
}
