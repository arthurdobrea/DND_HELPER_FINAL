"use client";

import { useState } from "react";

const DICE = [4, 6, 8, 10, 12, 20, 100];

/** Кости: сколько, какие и модификатор; показывает сумму и расклад. */
export function Dice() {
  const [count, setCount] = useState(1);
  const [bonus, setBonus] = useState(0);
  const [res, setRes] = useState<{ total: number; text: string; crit: "" | "max" | "min" } | null>(null);
  const [log, setLog] = useState<string[]>([]);

  function roll(sides: number) {
    const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
    const total = rolls.reduce((a, b) => a + b, 0) + bonus;
    const b = bonus ? ` ${bonus > 0 ? "+" : "−"} ${Math.abs(bonus)}` : "";
    setRes({ total, text: `${count}d${sides}${b}: ${rolls.join(" + ")}${b}`, crit: count === 1 && sides === 20 ? (rolls[0] === 20 ? "max" : rolls[0] === 1 ? "min" : "") : "" });
    setLog((l) => [`${count}d${sides}${b} = ${total}`, ...l].slice(0, 6));
  }
  const step = (label: string, value: number, set: (n: number) => void, min: number, max: number) => (
    <div className="flex items-center gap-1.5">
      <span className="text-sm text-muted">{label}</span>
      <button type="button" className="btn h-9 w-9 !p-0" onClick={() => set(Math.max(min, value - 1))} aria-label={`${label}: меньше`}>−</button>
      <b className="w-7 text-center">{value}</b>
      <button type="button" className="btn h-9 w-9 !p-0" onClick={() => set(Math.min(max, value + 1))} aria-label={`${label}: больше`}>+</button>
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="text-center">
        <div className={`font-display text-8xl leading-none ${res?.crit === "min" ? "text-blood" : res?.crit === "max" ? "text-[#ffd166]" : "text-accent"}`} aria-live="polite">
          {res?.total ?? "—"}
        </div>
        <p className="mt-2 text-sm text-muted">{res ? res.text : "Выберите кость"}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {DICE.map((d) => (
          <button key={d} type="button" className={`btn ${d === 20 ? "btn-primary" : ""}`} onClick={() => roll(d)}>
            d{d}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-2">
        {step("Сколько", count, setCount, 1, 30)}
        {step("Бонус", bonus, setBonus, -20, 30)}
      </div>
      {log.length > 1 && <p className="text-center text-xs text-muted">Раньше: {log.slice(1).join(" · ")}</p>}
    </div>
  );
}
