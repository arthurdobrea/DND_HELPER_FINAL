"use client";

import { useState, useTransition } from "react";
import { Ico } from "@/components/Ico";
import { addToBattle } from "@/app/actions";

/** «В бой ×N»: добавляет существо к текущему бою и открывает трекер. */
export function ToBattle({ monsterKey, disabled = false, className = "" }: { monsterKey: string; disabled?: boolean; className?: string }) {
  const [count, setCount] = useState(1);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      <button type="button" className="btn btn-primary flex-1" disabled={pending || disabled} title="Добавить в текущий бой и открыть трекер" onClick={() => start(async () => setError((await addToBattle(monsterKey, count)) ?? ""))}>
        <Ico n="sword" /> {pending ? "Добавляю…" : "В бой"}
      </button>
      <button type="button" className="btn h-10 w-9 !p-0" onClick={() => setCount((n) => Math.max(1, n - 1))} aria-label="Меньше">−</button>
      <b className="w-6 text-center" aria-label="Сколько">{count}</b>
      <button type="button" className="btn h-10 w-9 !p-0" onClick={() => setCount((n) => Math.min(20, n + 1))} aria-label="Больше">+</button>
      {error && <span className="basis-full text-sm text-blood">{error}</span>}
    </span>
  );
}
