type Fields = { rate: string; grace: string; cap: string };

export function feeFields(attributes: Record<string, unknown> = {}): Fields {
  return {
    rate: String(attributes.lateFeePerHour ?? ''),
    grace: String(attributes.lateGraceMinutes ?? '0'),
    cap: String(attributes.lateFeeCap ?? ''),
  };
}

export function feeAttributes(fields: Fields) {
  if (!fields.rate.trim()) return {};
  const rate = Number(fields.rate);
  const grace = Number(fields.grace);
  const cap = fields.cap.trim() ? Number(fields.cap) : null;
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= 999999999;
  if (!valid(rate) || !Number.isInteger(grace) || grace < 0 || grace > 1440 || (cap !== null && !valid(cap))) return null;
  return { lateFeePerHour: rate, lateGraceMinutes: grace, ...(cap !== null ? { lateFeeCap: cap } : {}) };
}

export function LateFeeFields({ fields, onChange, disabled, unit }: {
  fields: Fields; onChange: (next: Fields) => void; disabled: boolean; unit: 'phòng' | 'xe';
}) {
  const input = (field: keyof Fields, label: string, placeholder: string) => (
    <label className="block text-xs font-semibold text-slate-800">{label}
      <input className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
        type="number" min={field === 'grace' ? 0 : 1} max={field === 'grace' ? 1440 : 999999999}
        step={1} disabled={disabled || (field !== 'rate' && !fields.rate)}
        value={fields[field]} placeholder={placeholder} onChange={e => onChange({ ...fields, [field]: e.target.value })}/>
    </label>
  );
  return <fieldset className="space-y-2 rounded-xl border border-teal-100 bg-teal-50/50 p-4">
    <legend className="px-1 text-sm font-bold text-teal-950">Phí trả trễ mỗi {unit}</legend>
    <div className="grid gap-3 sm:grid-cols-3">
      {input('rate', 'Phí mỗi giờ (VND)', 'Không tính phí')}
      {input('grace', 'Miễn phí (phút)', '0')}
      {input('cap', 'Mức trần (VND)', 'Không giới hạn')}
    </div>
    <p className="text-xs leading-relaxed text-slate-600">Sau thời gian miễn phí, mỗi giờ bắt đầu tính một lần. Xóa mức phí để tắt. Thay đổi áp dụng cho đơn mới.</p>
  </fieldset>;
}
