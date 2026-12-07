'use client';

import { PartnerRouteGuard } from '@/features/operator/access/PartnerRouteGuard';
import { PartnerWorkspaceLayout } from '@/features/operator/common/components/PartnerWorkspaceLayout';
import { GroupChatHub } from '@/features/traveler/groups/components/GroupChatHub';

export default function PartnerMessagesPage() {
  return (
    <PartnerRouteGuard route="dashboard">
      <PartnerWorkspaceLayout activeTab="messages">
        <div className="p-3 sm:p-4">
          <GroupChatHub embeddedInPartner />
        </div>
      </PartnerWorkspaceLayout>
    </PartnerRouteGuard>
  );
}
