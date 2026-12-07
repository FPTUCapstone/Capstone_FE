'use client';

import { useEffect, useLayoutEffect } from 'react';
import type { AdministrationRole } from '@/features/auth/session/authSession';
import { GroupChatHub } from '@/features/traveler/groups/components/GroupChatHub';
import { setChatBffBasePath } from '@/features/traveler/groups/services/travelGroupApi';

interface AdminMessagesWorkspaceProps {
  userId: number;
  role: AdministrationRole;
  fullName: string;
}

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function AdminMessagesWorkspace({ userId, role, fullName }: AdminMessagesWorkspaceProps) {
  useIsomorphicLayoutEffect(() => {
    setChatBffBasePath('/api/admin/messages');
    return () => {
      setChatBffBasePath(null);
    };
  }, []);

  return (
    <GroupChatHub
      embeddedInConsole
      consoleSession={{ userId, role, fullName }}
    />
  );
}
