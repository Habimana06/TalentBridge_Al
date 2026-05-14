import { createContext, useCallback, useContext, useMemo, useState } from "react";

const ToastContext = createContext(null);

function ToastItem({ toast, onClose }) {
  const tone =
    toast.variant === "success"
      ? "border-emerald-600/20 bg-emerald-50"
      : toast.variant === "error"
        ? "border-rose-600/20 bg-rose-50"
        : "border-slate-200 bg-white";

  return (
    <div className={`w-[min(420px,calc(100vw-2rem))] rounded-2xl border p-4 shadow-lg ${tone}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-slate-900">{toast.title}</div>
          {toast.message ? <div className="mt-1 text-sm text-slate-600">{toast.message}</div> : null}
        </div>
        <button
          className="rounded-lg px-2 py-1 text-sm text-slate-600 hover:bg-slate-900/5 hover:text-slate-900"
          onClick={onClose}
          aria-label="Close"
          type="button"
        >
          ×
        </button>
      </div>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    ({ title, message, variant = "info", durationMs = 2800 }) => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const toast = { id, title, message, variant };
      setToasts((prev) => [toast, ...prev].slice(0, 5));
      window.setTimeout(() => remove(id), durationMs);
    },
    [remove]
  );

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed right-4 top-4 z-50 flex flex-col gap-3">{toasts.map((t) => <ToastItem key={t.id} toast={t} onClose={() => remove(t.id)} />)}</div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

