import { formatVnd } from './commercialServiceApi';

export type LatePolicy = { perHour: number; graceMinutes: number; cap?: number | null };
export type Terms = { securityPerUnit: number; policy?: LatePolicy | null; code?: string };

export function readPolicy(attributes?: Record<string, unknown> | null): LatePolicy | null {
  if (typeof attributes?.lateFeePerHour !== 'number' || attributes.lateFeePerHour <= 0) return null;
  return {
    perHour: attributes.lateFeePerHour,
    graceMinutes: Number(attributes.lateGraceMinutes ?? 0),
    cap: typeof attributes.lateFeeCap === 'number' ? attributes.lateFeeCap : null,
  };
}

export function ReturnTerms({ terms, quantity, vehicle = false }: { terms?: Terms; quantity: number; vehicle?: boolean }) {
  if (!terms || (!terms.policy && !terms.securityPerUnit)) return null;
  const { securityPerUnit, policy } = terms;
  const unit = vehicle ? 'xe' : 'phòng';
  return (
    <div className="space-y-1 rounded-xl border border-[#C2D6CC] bg-[#F2F7F4] p-3 text-xs leading-relaxed text-[#1C2928]">
      {securityPerUnit > 0 && (
        <p>
          <strong className="text-[#174B4A]">Bảo đảm khi nhận {unit} {formatVnd(securityPerUnit * quantity)}</strong>{' '}
          ({formatVnd(securityPerUnit)} mỗi {unit}). Thu riêng tại chỗ, hoàn phần còn lại sau khi hai bên đối chiếu.
        </p>
      )}
      {policy && (
        <p>
          Trả trễ được miễn {policy.graceMinutes} phút. Sau đó tính {formatVnd(policy.perHour)} cho mỗi giờ bắt đầu trên mỗi {unit}
          {policy.cap ? ', tối đa ' + formatVnd(policy.cap) + ' mỗi ' + unit : ''}. Bạn có thể phản đối biên bản trước khi quyết toán.
        </p>
      )}
    </div>
  );
}
