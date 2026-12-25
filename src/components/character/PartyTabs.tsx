"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Crest } from "@/components/Crest";
import { Ico } from "@/components/Ico";
import { HpBar } from "@/components/PageHead";
import { ONLINE_MS } from "@/lib/presence";

export type PartyTab = { id: number; name: string; role: string; roleText: string; hp: number; hpMax: number; ageMs: number | null };

/**
 * Переключатель героев над страницей: «Вся партия» и по вкладке на героя — герб, хиты, на связи ли игрок.
 * Связь спрашивает раз в 4 с; правка героя (сокет сервера) сразу обновляет всю страницу.
 */
export function PartyTabs({ heroes, current }: { heroes: PartyTab[]; current: number | null }) {
  const [ages, setAges] = useState<Record<number, { ageMs: number | null }>>({});
  const router = useRouter();
  useEffect(() => {
    const load = () =>
      fetch("/api/sync/presence", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => j && setAges(j))
        .catch(() => {});
    const t = setInterval(load, 4000);
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout>;
    let wait: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const connect = () => {
      ws = new WebSocket(`ws://${location.hostname}:${process.env.NEXT_PUBLIC_WS_PORT ?? 3001}/`);
      ws.onmessage = (e) => {
        if (JSON.parse(String(e.data)).type !== "changed") return;
        clearTimeout(wait); // пачка правок подряд — одно обновление
        wait = setTimeout(() => { load(); router.refresh(); }, 250);
      };
      ws.onclose = () => { if (!closed) retry = setTimeout(connect, 3000); };
    };
    connect();
    return () => { closed = true; clearInterval(t); clearTimeout(retry); clearTimeout(wait); ws?.close(); };
  }, [router]);

  const tab = (on: boolean) => `block rounded-[14px] border-2 px-3 py-2.5 ${on ? "border-text bg-panel-2" : "border-transparent bg-panel hover:bg-panel-2"}`;
  return (
    <nav aria-label="Герои партии" className="mb-4 grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,10rem),1fr))]">
      <Link href="/heroes" aria-current={current === null ? "page" : undefined} className={tab(current === null)}>
        <span className="flex items-center gap-2 text-lg font-bold"><Ico n="people" /> Вся партия</span>
        <span className="text-sm text-muted">кто с чем</span>
      </Link>
      {heroes.map((h) => {
        const age = ages[h.id] ? ages[h.id].ageMs : h.ageMs;
        const online = age !== null && age < ONLINE_MS;
        return (
          <Link key={h.id} href={`/heroes/${h.id}`} aria-current={current === h.id ? "page" : undefined} className={tab(current === h.id)}>
            <span className="flex items-center gap-2.5">
              <Crest id={h.id} role={h.role} size={36} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate font-bold">{h.name}</span>
                <span className="block truncate text-sm text-muted">{h.hp} / {h.hpMax}, {h.roleText}</span>
              </span>
              <i title={online ? "на связи" : "не в сети"} className="h-2.5 w-2.5 shrink-0 self-start rounded-full" style={{ background: online ? "#4fd1b0" : "#ff6b5e" }} />
            </span>
            <HpBar hp={h.hp} max={h.hpMax} className="mt-2 !h-1.5" />
          </Link>
        );
      })}
    </nav>
  );
}
