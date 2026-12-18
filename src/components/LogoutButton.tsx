"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { webLogout } from "@/lib/authApi";
import { AuthStorage } from "@/features/auth/session/authSession";
import { operatorVi } from "@/features/operator/common/resources/vi";
import LogoutDialog from "./LogoutDialog";

export default function LogoutButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  const logoutInFlightRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (logoutInFlightRef.current) return;
    logoutInFlightRef.current = true;
    setErrorMessage(null);
    try {
      await webLogout();
    } catch {
      // BR-13: client session must still be cleared if server-side sign-out fails.
    } finally {
      AuthStorage.clear();
      setOpen(false);
      logoutInFlightRef.current = false;
      router.replace("/sign-in");
      router.refresh();
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setErrorMessage(null);
          setOpen(true);
        }}
        aria-label={operatorVi.logout.button}
        className={`inline-flex h-9 min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#DCE2DD] bg-white px-3 text-xs font-semibold text-[#4A5D58] transition hover:border-[#174B4A]/40 hover:bg-[#F3F7F4] hover:text-[#103B39] active:scale-[0.98] ${className}`}
      >
        <span className="material-symbols-outlined text-base" aria-hidden="true">
          logout
        </span>
        {operatorVi.logout.button}
      </button>

      <LogoutDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={handleConfirm}
        errorMessage={errorMessage}
      />
    </>
  );
}
