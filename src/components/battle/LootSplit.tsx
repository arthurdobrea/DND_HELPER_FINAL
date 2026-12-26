"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { giveLoot, splitLootCoins } from "@/app/battle/loot-actions";
import type { PoolItem } from "@/lib/loot-pool";

export type Sharer = { id: number; name: string; /** Играет через приложение: вещь дойдёт до телефона. */ app: boolean };

/** Делёж добычи: кто что просит. Обновляется сам, когда игрок ставит отметку. */
export function LootSplit({ items, cp, heroes }: { items: PoolItem[]; cp: number; heroes: Sharer[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [out, setOut] = useState<number[]>([]);
  useEffect(() => {
    const load = () => router.refresh();
    window.addEventListener("dnd:want", load);
    return () => window.removeEventListener("dnd:want", load);
  }, [router]);
  if (items.length === 0 && cp === 0) return null;
  const run = (f: () => Promise<string | null>) => start(async () => setError((await f()) ?? ""));
  const players = heroes.filter((h) => h.app);
  const single = items.filter((i) => i.wants.length === 1);
  const share = heroes.filter((h) => !out.includes(h.id));
  return (
    <section className="card !border-accent p-4">
      <h2 className="font-display text-xl">Делёж добычи</h2>
      <p className="text-sm text-muted">Игроки видят это на телефонах и отмечают, что им нужно.</p>
      {error && <p role="alert" className="mt-2 text-blood">{error}</p>}
      {cp > 0 && (
        <div className="mt-3 border-t border-border pt-3">
          <b>Монеты: {cp / 100} зм</b>
          <div className="my-2 flex flex-wrap gap-1.5">
            {heroes.map((h) => (
              <button key={h.id} type="button" aria-pressed={!out.includes(h.id)} className={`chip ${out.includes(h.id) ? "" : "chip-on"}`} onClick={() => setOut((o) => (o.includes(h.id) ? o.filter((x) => x !== h.id) : [...o, h.id]))}>
                {h.name}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-primary" disabled={pending || share.length === 0} onClick={() => run(() => splitLootCoins(share.map((h) => h.id)))}>
            Разделить поровну{share.length > 0 && `: по ${Math.floor(cp / share.length) / 100} зм`}
          </button>
        </div>
      )}
      <ul>
        {items.map((i) => (
          <li key={i.id} className="mt-3 border-t border-border pt-3">
            <b className="block break-words">{i.name}</b>
            <span className="text-sm text-muted">{i.wants.length === 0 ? "Пока никто не просит" : i.wants.length === 1 ? `Просит ${i.wants[0].name}` : `Просят: ${i.wants.map((w) => w.name).join(", ")}`}</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {players.map((h) => (
                <button key={h.id} type="button" className={`btn ${i.wants.some((w) => w.id === h.id) ? "btn-primary" : "btn-ghost"}`} disabled={pending} onClick={() => run(() => giveLoot(i.id, h.id))}>
                  {h.name}
                </button>
              ))}
              <button type="button" className="btn btn-ghost btn-danger" disabled={pending} title="Никому: убрать из дележа" onClick={() => run(() => giveLoot(i.id, null))}>
                Убрать
              </button>
            </div>
          </li>
        ))}
      </ul>
      {single.length > 1 && (
        <button
          type="button"
          className="btn mt-4 w-full"
          disabled={pending}
          onClick={() => run(async () => {
            for (const i of single) {
              const e = await giveLoot(i.id, i.wants[0].id);
              if (e) return e;
            }
            return null;
          })}
        >
          Отдать всё, что просит только один: {single.length}
        </button>
      )}
    </section>
  );
}
