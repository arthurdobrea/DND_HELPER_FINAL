"use client";

import { useState } from "react";
import { Ico, type IcoName } from "@/components/Ico";
import { RichText } from "@/components/RichText";
import type { BagItem, BagKind, BagPlace } from "@/lib/hero-bag";

const KINDS: Record<BagKind, { label: string; icon: IcoName; color: string }> = {
  weapon: { label: "Оружие", icon: "sword", color: "var(--text)" },
  armor: { label: "Доспехи", icon: "shield", color: "#6fb6ff" },
  magic: { label: "Магия", icon: "gem", color: "#f0c667" },
  potion: { label: "Зелья и расходники", icon: "flask", color: "var(--blood)" },
  gear: { label: "Снаряжение", icon: "box", color: "var(--muted)" },
};
const PLACES: Record<NonNullable<BagPlace>, string> = { main: "в правой руке", off: "в левой руке", both: "в двух руках", armor: "надет", worn: "надето", home: "оставлено дома" };
const num = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
const price = (cp: number) => (cp >= 100 ? `${num(cp / 100)} зм` : cp >= 10 ? `${num(cp / 10)} см` : `${cp} мм`);

/** Содержимое сумки: поиск, фильтры, по нажатию — описание. Только просмотр: вещами распоряжается игрок. */
export function HeroBagList({ items }: { items: BagItem[] }) {
  const [filter, setFilter] = useState<"all" | "on" | BagKind>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const worn = (i: BagItem) => i.place !== null && i.place !== "home";
  const shown = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => (filter === "all" || (filter === "on" ? worn(item) : item.kind === filter)) && item.name.toLowerCase().includes(q.trim().toLowerCase()));
  const chips: ["all" | "on" | BagKind, string][] = [
    ["all", "Всё"],
    ["on", "Надето и в руках"],
    ...(Object.keys(KINDS) as BagKind[]).filter((k) => items.some((i) => i.kind === k)).map((k): [BagKind, string] => [k, KINDS[k].label]),
  ];

  if (items.length === 0) return <p className="mt-3 text-muted">Сумка пуста.</p>;
  return (
    <>
      <div className="my-3.5 flex flex-wrap gap-2">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Найти вещь" aria-label="Найти вещь" className="input min-h-10 flex-[1_1_12rem]" />
        {chips.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`chip min-h-10 ${filter === k ? "chip-on" : ""}`}>{l}</button>
        ))}
      </div>
      {shown.length === 0 && <p className="text-muted">Такого в сумке нет.</p>}
      <ul className="grid items-start gap-2 [grid-template-columns:repeat(auto-fill,minmax(min(100%,20rem),1fr))]">
        {shown.map(({ item: i, index }) => {
          const on = open === index;
          return (
            <li key={index} className={`rounded-xl border bg-well ${on ? "border-text" : "border-transparent"}`}>
              <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : index)} className="flex min-h-[3.9rem] w-full items-center gap-3 rounded-xl px-3 py-2 text-left leading-tight hover:bg-white/5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-panel-2" style={{ color: KINDS[i.kind].color }}>
                  <Ico n={i.ranged ? "bow" : KINDS[i.kind].icon} size={22} />
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block break-words">{i.name}</b>
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted">
                    {i.gist || KINDS[i.kind].label}
                    {i.place && <span className={`tag ${i.place === "home" ? "" : "!bg-accent/15 !text-accent"}`}>{PLACES[i.place]}</span>}
                    {i.fresh && <span className="tag !bg-[#f0c667]/15 !text-[#f0c667]">новое</span>}
                    {!i.identified && <span className="tag !bg-[#f0c667]/15 !text-[#f0c667]">не опознано</span>}
                  </span>
                </span>
                {(i.qty !== 1 || i.charges) && <span className="shrink-0 font-display text-xl">{i.qty !== 1 ? `×${i.qty}` : `${i.charges!.left}/${i.charges!.max}`}</span>}
              </button>
              {on && (
                <div className="space-y-2 px-3 pb-3 text-sm sm:pl-[4.1rem]">
                  {i.desc ? <RichText text={i.desc} className="space-y-1" /> : <p className="text-muted">Описания нет.</p>}
                  <p className="text-muted">
                    {[
                      i.charges && `зарядов ${i.charges.left} из ${i.charges.max}`,
                      i.needsAttune && (i.attuned ? "герой настроен" : "нужна настройка"),
                      i.from,
                      i.weight > 0 && `вес ${num(i.weight)} фнт`,
                      i.costCp > 0 && `${price(i.costCp)}${i.qty > 1 ? " за штуку" : ""}`,
                      i.hoursLeft !== null && `хранится ещё ${i.hoursLeft} ч`,
                    ].filter(Boolean).join(", ")}
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
