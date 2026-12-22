import type { ReactNode } from "react";

/** Шапка страницы: заголовок, одна строка пояснения и действия справа. */
export function PageHead({ title, sub, children, className = "mb-5" }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-wrap items-end gap-x-4 gap-y-3 ${className}`}>
      <div className="min-w-0 flex-[1_1_18rem]">
        <h1 className="font-display text-[clamp(1.9rem,3.2vw,2.5rem)] leading-[1.08]">{title}</h1>
        {sub && <p className="mt-1 max-w-[66ch] text-base text-muted">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** Полоса хитов: бирюзовая, жёлтая, красная. */
export function HpBar({ hp, max, className = "" }: { hp: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (hp / max) * 100)) : 0;
  return (
    <div className={`h-2 overflow-hidden rounded-full bg-white/10 ${className}`}>
      <div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, backgroundColor: hpColor(pct) }} />
    </div>
  );
}
export const hpColor = (pct: number) => (pct > 50 ? "#4fd1b0" : pct > 25 ? "#f3b562" : "#ff6b5e");
