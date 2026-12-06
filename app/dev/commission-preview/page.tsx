import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CommissionPreviewClient } from './CommissionPreviewClient';

export const metadata: Metadata = {
  title: 'Kiểm thử bảng kê hoa hồng & đối soát',
};

export default function CommissionPreviewPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  return <CommissionPreviewClient />;
}
