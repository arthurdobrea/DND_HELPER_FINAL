"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { declineOrder, sellOrder, setShopOpen } from "@/app/shop/actions";
import { Ico } from "@/components/Ico";

export type OrderRow = { id: number; hero: string; purseGp: number; name: string; qty: number; price: number | null };

/** Открыт ли магазин для игроков. */
export function ShopOpenButton({ open }: { open: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className={`btn ${open ? "btn-primary" : ""}`} aria-pressed={open} disabled={pending} onClick={() => start(() => setShopOpen(!open))} title={open ? "Закрыть: полка пропадёт с телефонов" : "Игроки увидят товары на телефонах и смогут просить купить"}>
      <Ico n={open ? "unlock" : "lock"} /> {open ? "Открыт для игроков" : "Открыть игрокам"}
    </button>
  );
}

function Row({ o }: { o: OrderRow }) {
  const [price, setPrice] = useState(o.price === null ? "" : String(o.price));
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const each = Number(price.replace(",", "."));
  const ok = price.trim() !== "" && Number.isFinite(each) && each >= 0;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border py-3 first:border-0">
      <span className="min-w-0 flex-[1_1_16rem] leading-tight">
        <b className="block break-words text-lg">{o.name}{o.qty > 1 && ` ×${o.qty}`}</b>
        <span className="text-sm text-muted">{o.hero}, в кошельке {o.purseGp} зм</span>
        {error && <span role="alert" className="block text-sm text-blood">{error}</span>}
      </span>
      <label className="flex items-center gap-2 text-sm text-muted">
        Цена{o.qty > 1 && " за штуку"}
        <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" className="input w-24 text-center text-text" /> зм
      </label>
      <button type="button" className="btn btn-primary" disabled={!ok || pending} onClick={() => start(async () => setError((await sellOrder(o.id, each)) ?? ""))}>
        Продать{ok && o.qty > 1 && ` за ${Math.round(each * o.qty * 100) / 100}`}
      </button>
      <button type="button" className="btn btn-ghost" disabled={pending} onClick={() => start(() => declineOrder(o.id))}>
        Отказать
      </button>
    </li>
  );
}

/** Заявки игроков. Новая приходит по сокету (событие от ReactionFloat), страница обновляется сама. */
export function Orders({ list }: { list: OrderRow[] }) {
  const router = useRouter();
  useEffect(() => {
    const load = () => router.refresh();
    window.addEventListener("dnd:order", load);
    return () => window.removeEventListener("dnd:order", load);
  }, [router]);
  if (list.length === 0) return null;
  return (
    <section className="card mt-4 !border-accent px-4 pt-3 pb-1">
      <h2 className="font-display text-xl">Хотят купить</h2>
      <ul>
        {list.map((o) => (
          // Цена в ключе: мастер поменял её на полке — поле заявки покажет новую.
          <Row key={`${o.id}-${o.qty}-${o.price}`} o={o} />
        ))}
      </ul>
    </section>
  );
}
