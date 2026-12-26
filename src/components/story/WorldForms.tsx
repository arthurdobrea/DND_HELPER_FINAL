"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Ico } from "@/components/Ico";

export type Field = { name: string; label: string; hint?: string; value?: string; kind?: "line" | "text" | "number" };

/** Кнопка, под которой открывается форма: новая запись или правка. save получает поля формы. */
export function FormButton({ label, fields, save, primary = false, icon = "edit" }: { label: string; fields: Field[]; save: (f: Record<string, string>) => Promise<void>; primary?: boolean; icon?: "edit" | "plus" }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  if (!open)
    return (
      <button type="button" className={`btn ${primary ? "btn-primary min-h-11 px-4" : "btn-ghost"}`} onClick={() => setOpen(true)}>
        <Ico n={icon} /> {label}
      </button>
    );
  return (
    <form
      className={`w-full space-y-3 ${primary ? "card max-w-2xl p-4" : "border-t border-border pt-3"}`}
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v)]));
        start(async () => {
          await save(f);
          setOpen(false);
        });
      }}
    >
      <div className="flex flex-wrap gap-3">
        {fields.map((f, i) => (
          <label key={f.name} className={f.kind === "number" ? "" : "w-full"}>
            <span className="mb-1 block text-sm text-muted">{f.label}</span>
            {f.kind === "text" ? (
              <textarea name={f.name} defaultValue={f.value} placeholder={f.hint} rows={3} maxLength={4000} className="input w-full" />
            ) : (
              <input name={f.name} defaultValue={f.value} placeholder={f.hint} required={i === 0} autoFocus={i === 0} maxLength={160} {...(f.kind === "number" ? { type: "number", min: 0 } : {})} className={`input ${f.kind === "number" ? "w-28 text-center" : "w-full"}`} />
            )}
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <button className="btn btn-primary" disabled={pending}>{pending ? "Сохраняю…" : "Сохранить"}</button>
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Отмена</button>
      </div>
    </form>
  );
}

/** Кнопка действия; ask — вопрос перед ним. */
export function ActButton({ act, ask, children, className = "btn", title, disabled, pressed }: { act: () => Promise<unknown>; ask?: string; children: ReactNode; className?: string; title?: string; disabled?: boolean; pressed?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className={className} title={title} aria-label={title} aria-pressed={pressed} disabled={disabled || pending} onClick={() => (!ask || confirm(ask)) && start(async () => void (await act()))}>
      {children}
    </button>
  );
}
