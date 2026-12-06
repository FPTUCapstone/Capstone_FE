import type { Metadata } from "next";

import { CommissionStatementsScreen } from "@/features/commission/operator/CommissionStatementsScreen";
import { PartnerRouteGuard } from "@/features/operator/access/PartnerRouteGuard";

export const metadata: Metadata = {
  title: "Bảng kê hoa hồng | Đối tác | TripMate",
};

export default function PartnerCommissionStatementsPage() {
  return (
    <PartnerRouteGuard route="dashboard">
      <CommissionStatementsScreen />
    </PartnerRouteGuard>
  );
}
