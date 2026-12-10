import type { Metadata } from 'next';
import { PaymentSettingsScreen } from '@/features/operator/payment-settings/PaymentSettingsScreen';

export const metadata: Metadata = { title: 'Kết nối thanh toán payOS' };

export default function ProviderPaymentSettingsPage() {
  return <PaymentSettingsScreen actor="provider" />;
}
