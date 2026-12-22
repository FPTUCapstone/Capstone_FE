import { CANCELLATION_RULE_LINES, type ServiceCancellationRule } from './serviceTerms';

/**
 * TM-253 (D2, D3): the one cancellation policy a traveler relies on is TripMate's table. The provider's own text is
 * only a note (documents to bring, counter hours) and never changes the refund.
 */
export function ServiceCancellationTerms({ rule, providerNote, className = '' }: {
  rule: ServiceCancellationRule;
  providerNote?: string | null;
  className?: string;
}) {
  const note = providerNote?.trim();
  return (
    <div className={`space-y-2 ${className}`}>
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">Chính sách hủy của TripMate</h3>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm text-[#3B4E4A]">
          {CANCELLATION_RULE_LINES[rule].map((line) => <li key={line}>{line}</li>)}
        </ul>
      </div>
      {note ? (
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">Lưu ý từ đối tác</h3>
          <p className="mt-1 text-sm text-[#3B4E4A]">{note}</p>
          <p className="mt-0.5 text-[11px] text-[#7C8E89]">Lưu ý này không thay đổi mức hoàn tiền ở trên.</p>
        </div>
      ) : null}
    </div>
  );
}
