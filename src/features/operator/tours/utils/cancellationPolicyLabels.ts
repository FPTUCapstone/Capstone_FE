export interface CancellationPolicyDisplay {
  name: string;
  description: string | null;
}

const KNOWN_POLICY_TRANSLATIONS: Record<string, CancellationPolicyDisplay> = {
  'standard scheduled departure': {
    name: 'Chính sách hủy tour tiêu chuẩn',
    description: 'Áp dụng mặc định cho các tour khởi hành định kỳ.',
  },
};

/**
 * Translates known English cancellation policy templates from the DB into Vietnamese
 * for display while keeping the underlying database records untouched.
 */
export function getCancellationPolicyDisplay(policy: {
  name: string;
  description?: string | null;
}): CancellationPolicyDisplay {
  const normalized = policy.name.trim().toLowerCase();
  const known = KNOWN_POLICY_TRANSLATIONS[normalized];
  if (known) return known;
  return {
    name: policy.name,
    description: policy.description ?? null,
  };
}
