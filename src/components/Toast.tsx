"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { Icon, type IconName } from "./Icon";

export type ToastKind = "success" | "error" | "info";

export interface ToastInput {
  kind?: ToastKind;
  title: string;
  description?: string;
}

interface ToastItem extends Required<Pick<ToastInput, "title" | "kind">> {
  id: number;
  description?: string;
}

interface ToastApi {
  toast: (input: ToastInput) => void;
}

const noop: ToastApi = { toast: () => {} };
const ToastContext = createContext<ToastApi>(noop);

export function useToast() {
  return useContext(ToastContext).toast;
}

const ICONS: Record<ToastKind, IconName> = {
  success: "checkCircle",
  error: "warningCircle",
  info: "info",
};

/** مرکز توست سراسری: پیام‌های موفقیت/خطا/اطلاع‌رسانی با انیمیشن و بستن دستی */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = nextId.current++;
      const item: ToastItem = {
        id,
        kind: input.kind ?? "info",
        title: input.title,
        description: input.description,
      };
      setItems((prev) => [...prev.slice(-3), item]);
      const timer = setTimeout(() => dismiss(id), 4200);
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  const api = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-viewport" aria-live="polite" aria-atomic="false">
        {items.map((item) => {
          return (
            <div
              key={item.id}
              className={`toast toast-${item.kind}`}
              role={item.kind === "error" ? "alert" : "status"}
            >
              <Icon name={ICONS[item.kind]} size={18} className="toast-icon" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold leading-6">
                  {item.title}
                </p>
                {item.description && (
                  <p className="mt-0.5 text-[11.5px] leading-5 muted">
                    {item.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="toast-close"
                aria-label="بستن اعلان"
              >
                <Icon name="x" size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
