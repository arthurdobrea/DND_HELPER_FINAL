/** Мелкие элементы интерфейса под палец: сегменты, чипы, степперы, нижние листы. */
import { useEffect, type ReactNode } from "react";

export function Segmented<T extends string | number>({ value, onChange, options, small = false }: { value: T; onChange: (v: T) => void; options: { id: T; label: ReactNode }[]; small?: boolean }) {
  return (
    <div className="flex gap-1 rounded-2xl border border-border bg-panel p-1">
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          onClick={() => onChange(o.id)}
          className={`flex-1 rounded-xl px-1 whitespace-nowrap ${small ? "py-1.5 text-[13px]" : "py-2.5 text-[14px]"} font-medium transition-colors ${value === o.id ? "bg-panel-2 text-accent shadow-[inset_0_0_0_1px_var(--border)]" : "text-muted"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ on, onClick, children }: { on?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`chip ${on ? "chip-on" : ""}`}>
      {children}
    </button>
  );
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

/** Число с кнопками −/+ (крупные, под палец). */
export function Stepper({ value, onChange, min = 0, max = 999, step = 1, suffix }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  return (
    <div className="flex items-stretch overflow-hidden rounded-xl border border-border bg-panel-2">
      <button type="button" className="w-10 shrink-0 text-xl text-muted active:bg-panel" onClick={() => onChange(clamp(value - step))}>
        −
      </button>
      <input
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/[^\d-]/g, ""));
          if (Number.isFinite(n)) onChange(clamp(n));
        }}
        className="w-full min-w-0 bg-transparent text-center text-[16px] font-semibold outline-none"
      />
      {suffix && <span className="self-center pr-1 text-xs text-muted">{suffix}</span>}
      <button type="button" className="w-10 shrink-0 text-xl text-muted active:bg-panel" onClick={() => onChange(clamp(value + step))}>
        +
      </button>
    </div>
  );
}

/** Набор переключаемых чипов (классы, навыки, типы урона). */
export function Toggles({ map, value, onChange }: { map: Record<string, string>; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {Object.entries(map).map(([k, v]) => {
        const on = value.includes(k);
        return (
          <Chip key={k} on={on} onClick={() => onChange(on ? value.filter((x) => x !== k) : [...value, k])}>
            {v}
          </Chip>
        );
      })}
    </div>
  );
}

export const options = (map: Record<string, string>) =>
  Object.entries(map).map(([k, v]) => (
    <option key={k} value={k}>
      {v}
    </option>
  ));

/** Нижний лист поверх экрана. full — почти на весь экран. */
export function Sheet({ open, onClose, title, children, full = false, footer }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; full?: boolean; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fade-in fixed inset-0 z-50 flex flex-col justify-end bg-black/60" onClick={onClose}>
      <div
        className={`sheet-up flex flex-col rounded-t-3xl border-t border-border bg-bg ${full ? "h-[94dvh]" : "max-h-[88dvh]"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 pt-3 pb-2">
          <div className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-border" />
          <div className="h-display min-w-0 flex-1 truncate text-2xl text-accent">{title}</div>
          <button type="button" className="h-9 w-9 rounded-full bg-panel-2 text-muted" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
        {footer && <div className="border-t border-border bg-panel px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

export function Empty({ icon, title, text, action }: { icon: string; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 text-5xl">{icon}</div>
      <div className="h-display text-2xl text-text">{title}</div>
      <p className="mt-1 text-sm text-muted">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-5 mb-2 flex items-center gap-2">
      <h2 className="h-display text-xl text-accent">{children}</h2>
      <div className="h-px flex-1 bg-gradient-to-r from-border to-transparent" />
      {right}
    </div>
  );
}
