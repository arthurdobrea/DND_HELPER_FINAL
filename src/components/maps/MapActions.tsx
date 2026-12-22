"use client";

import { Ico } from "@/components/Ico";
import { useTransition } from "react";
import { deleteMap, renameMap } from "@/app/map-actions";

export function MapActions({ id, title }: { id: number; title: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-1">
      <button
        className="btn"
        disabled={pending}
        onClick={() => {
          const t = prompt("Новое название", title);
          if (t) start(() => renameMap(id, t));
        }}
      >
        <Ico e="✏️" />
      </button>
      <button
        className="btn btn-danger"
        disabled={pending}
        onClick={() => confirm(`Удалить карту «${title}» вместе со всеми пинами и записями?`) && start(() => deleteMap(id))}
      >
        <Ico e="🗑" />
      </button>
    </div>
  );
}
