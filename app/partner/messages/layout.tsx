import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Nhóm tour & Tin nhắn | Đối tác',
};

export default function PartnerMessagesLayout({ children }: { children: ReactNode }) {
  return children;
}
