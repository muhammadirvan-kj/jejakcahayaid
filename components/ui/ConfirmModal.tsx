"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { AlertTriangle, HelpCircle, X } from "lucide-react";

export interface ConfirmOptions {
  title?: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "default";
}

type ConfirmFn = (options: ConfirmOptions | string) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirm must be used within ConfirmProvider");
  }
  return ctx;
}

interface PendingConfirm {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  const confirm = useCallback<ConfirmFn>((input) => {
    const options: ConfirmOptions =
      typeof input === "string"
        ? { title: "Konfirmasi", description: input, variant: "danger" }
        : input;
    return new Promise<boolean>((resolve) => {
      setPending({ options, resolve });
    });
  }, []);

  const handleClose = (result: boolean) => {
    if (pending) {
      pending.resolve(result);
      setPending(null);
    }
  };

  const isDanger = (pending?.options.variant ?? "danger") === "danger";

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => handleClose(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  isDanger
                    ? "bg-red-500/10 text-red-600"
                    : "bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]"
                }`}
              >
                {isDanger ? (
                  <AlertTriangle className="h-5 w-5" />
                ) : (
                  <HelpCircle className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-[var(--text-main)]">
                  {pending.options.title ?? "Konfirmasi Tindakan"}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                  {pending.options.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleClose(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-main)] hover:text-[var(--text-main)]"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleClose(false)}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg-main)] px-4 py-2 text-sm font-medium text-[var(--text-main)] hover:bg-[var(--border)]/40"
              >
                {pending.options.cancelLabel ?? "Batal"}
              </button>
              <button
                type="button"
                onClick={() => handleClose(true)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm transition ${
                  isDanger
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-[var(--accent-primary)] hover:opacity-90"
                }`}
              >
                {pending.options.confirmLabel ?? (isDanger ? "Ya, Hapus" : "Ya, Lanjutkan")}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}
