"use client";

import { useState, useTransition } from "react";
import { partyRest } from "@/app/heroes/actions";
import type { RestKind } from "@/lib/world-time";

/** Отдых всей партии: телефоны игроков восстанавливают героев сами. */
export function PartyRest() {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState("");
  const rest = (kind: RestKind, text: string) =>
    start(async () => {
      await partyRest(kind);
      setSaid(text);
    });
  return (
    <section className="card mt-5 flex flex-wrap items-center gap-2.5 p-4">
      <h2 className="mr-2 font-display text-xl">Отдых партии</h2>
      <button type="button" className="btn" disabled={pending} onClick={() => rest("short", "Короткий отдых: игроки выбирают, сколько костей хитов потратить. Прошёл 1 час.")}>
        Короткий, 1 ч
      </button>
      <button
        type="button"
        className="btn btn-primary"
        disabled={pending}
        onClick={() => confirm("Длинный отдых для всей партии? Хиты и ячейки восстановятся у всех, в мире пройдёт 8 часов.") && rest("long", "Длинный отдых отмечен, прошло 8 часов. Кто на связи, восстановится сразу, остальные — когда подключатся.")}
      >
        Длинный, 8 ч
      </button>
      <span role="status" className="text-sm text-muted">{said || "Кто не в сети, отдохнёт, когда подключится."}</span>
    </section>
  );
}
