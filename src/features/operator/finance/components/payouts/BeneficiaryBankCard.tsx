'use client';

import { useState } from 'react';
import { financeEn } from '../../resources/en';
import type {
  BeneficiaryBankAccountDto,
  BeneficiaryBankAccountInput,
} from '../../types/payoutLifecycle';

const VN_BANKS = [
  'Vietcombank',
  'VietinBank',
  'BIDV',
  'Agribank',
  'Techcombank',
  'MB Bank',
  'ACB',
  'VPBank',
  'Sacombank',
  'TPBank',
  'HDBank',
  'SHB',
  'VIB',
  'OCB',
  'MSB',
  'SeABank',
  'Eximbank',
  'LPBank',
  'Nam A Bank',
  'VietABank',
] as const;

interface BeneficiaryBankCardProps {
  bankInfo: BeneficiaryBankAccountDto;
  onUpdateBank: (updated: BeneficiaryBankAccountInput) => Promise<boolean | { success: boolean; message?: string }>;
  isLoading?: boolean;
}

const EMPTY_DRAFT: BeneficiaryBankAccountInput = {
  bankName: '',
  accountHolderName: '',
  accountNumber: '',
};

export function BeneficiaryBankCard({ bankInfo, onUpdateBank, isLoading = false }: BeneficiaryBankCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  // The account number field always starts empty: the server never returns the full number,
  // so there is nothing to prefill it with (UC-46 FE spec: edit form does not prefill it).
  const [draftBank, setDraftBank] = useState<BeneficiaryBankAccountInput>(EMPTY_DRAFT);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleStartEdit = () => {
    setDraftBank({
      bankName: bankInfo.bankName ?? '',
      accountHolderName: bankInfo.accountHolderName ?? '',
      accountNumber: '',
    });
    setErrorMessage(null);
    setIsEditing(true);
  };

  const handleCancel = () => {
    setDraftBank(EMPTY_DRAFT);
    setErrorMessage(null);
    setIsEditing(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedNumber = draftBank.accountNumber.trim();
    if (!draftBank.accountHolderName.trim() || !draftBank.bankName.trim() || !trimmedNumber) {
      setErrorMessage(financeEn.messages.MSG01);
      return;
    }
    if (!/^\d{6,25}$/.test(trimmedNumber)) {
      setErrorMessage('Số tài khoản ngân hàng phải gồm 6–25 chữ số (không chứa khoảng trắng hoặc ký tự đặc biệt).');
      return;
    }

    setIsSaving(true);
    try {
      const outcome = await onUpdateBank({
        bankName: draftBank.bankName.trim(),
        accountHolderName: draftBank.accountHolderName.trim().toUpperCase(),
        accountNumber: trimmedNumber,
      });
      const success = typeof outcome === 'boolean' ? outcome : outcome.success;
      const serverMessage = typeof outcome === 'boolean' ? undefined : outcome.message;

      if (success) {
        // Clear the typed account number from component state once saved (UC-46 FE spec:
        // security/privacy rules — it must not linger in client state after a successful save).
        setDraftBank(EMPTY_DRAFT);
        setIsEditing(false);
      } else {
        setErrorMessage(serverMessage || financeEn.messages.MSG127);
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-bold text-[#1C2928]">{financeEn.payouts.bank.title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{financeEn.payouts.bank.subtitle}</p>
        </div>

        {!isEditing && !isLoading && (
          <button
            type="button"
            onClick={handleStartEdit}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <span className="material-symbols-outlined text-[16px]">edit</span>
            <span>{financeEn.payouts.bank.editBtn}</span>
          </button>
        )}
      </div>

      {isEditing ? (
        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="bank-holder" className="block text-xs font-semibold text-slate-700 mb-1">
                {financeEn.payouts.bank.accountHolder}
              </label>
              <input
                id="bank-holder"
                type="text"
                value={draftBank.accountHolderName}
                onChange={(e) =>
                  setDraftBank((prev) => ({ ...prev, accountHolderName: e.target.value.toUpperCase() }))
                }
                placeholder="NGUYEN VAN AN"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium uppercase text-slate-800 transition-colors focus:border-[#174B4A] focus:outline-hidden"
              />
            </div>

            <div>
              <label htmlFor="bank-name" className="block text-xs font-semibold text-slate-700 mb-1">
                {financeEn.payouts.bank.bankName}
              </label>
              <input
                id="bank-name"
                type="text"
                list="vn-beneficiary-banks"
                value={draftBank.bankName}
                onChange={(e) => setDraftBank((prev) => ({ ...prev, bankName: e.target.value }))}
                placeholder="Vietcombank"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 transition-colors focus:border-[#174B4A] focus:outline-hidden"
              />
              <datalist id="vn-beneficiary-banks">
                {VN_BANKS.map((bank) => (
                  <option key={bank} value={bank} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="bank-number" className="block text-xs font-semibold text-slate-700 mb-1">
                {financeEn.payouts.bank.accountNumber}
              </label>
              <input
                id="bank-number"
                type="text"
                autoComplete="off"
                value={draftBank.accountNumber}
                onChange={(e) => setDraftBank((prev) => ({ ...prev, accountNumber: e.target.value }))}
                placeholder={financeEn.payouts.bank.accountNumberPlaceholder}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-medium text-slate-800 transition-colors focus:border-[#174B4A] focus:outline-hidden"
              />
            </div>
          </div>

          {errorMessage && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
              <span className="material-symbols-outlined text-[16px]">error</span>
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleCancel}
              disabled={isSaving}
              className="rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              {financeEn.payouts.bank.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-xl bg-[#174B4A] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#103B39] disabled:opacity-50"
            >
              {financeEn.payouts.bank.saveBtn}
            </button>
          </div>
        </form>
      ) : isLoading ? (
        <div role="status" className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[financeEn.payouts.bank.accountHolder, financeEn.payouts.bank.bankName, financeEn.payouts.bank.accountNumber].map((label) => (
            <div key={label} className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
              <span className="text-[11px] font-semibold text-slate-400">{label}</span>
              <p className="mt-1 text-xs font-medium text-slate-400">Đang tải…</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
            <span className="text-[11px] font-semibold text-slate-400">
              {financeEn.payouts.bank.accountHolder}
            </span>
            <p className="mt-1 text-xs font-bold text-[#1C2928] uppercase">
              {bankInfo.accountHolderName || financeEn.payouts.bank.notSet}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
            <span className="text-[11px] font-semibold text-slate-400">{financeEn.payouts.bank.bankName}</span>
            <p className="mt-1 text-xs font-bold text-[#1C2928]">
              {bankInfo.bankName || financeEn.payouts.bank.notSet}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
            <span className="text-[11px] font-semibold text-slate-400">
              {financeEn.payouts.bank.accountNumber}
            </span>
            <p className="mt-1 text-xs font-bold font-mono text-[#1C2928]">
              {bankInfo.maskedAccountNumber || financeEn.payouts.bank.notSet}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
