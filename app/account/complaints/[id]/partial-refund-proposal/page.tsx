import type { Metadata } from "next";

import { PartialRefundProposalPage } from "@/features/complaints/components/PartialRefundProposalPage";

export const metadata: Metadata = {
  title: "Đề xuất hoàn tiền một phần",
  description: "Chấp nhận hoặc từ chối đề xuất hoàn tiền một phần của đơn vị tổ chức tour.",
};

interface AccountPartialRefundProposalRouteProps {
  params: Promise<{ id: string }>;
}

/** UC-75 screen #97 Partial Refund Proposal. */
export default async function AccountPartialRefundProposalRoute({
  params,
}: AccountPartialRefundProposalRouteProps) {
  const { id } = await params;
  return <PartialRefundProposalPage complaintId={id} />;
}
