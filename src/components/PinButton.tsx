"use client";

import { Ico } from "@/components/Ico";
import { useTransition } from "react";

/** Кнопка «в закладки мира». toggle — привязанный server action (action.bind(null, …)). */
export function PinButton({ pinned, toggle }: { pinned: boolean; toggle: () => Promise<void> }) {
  const [pending, start] = useTransition();
  return (
    <button title={pinned ? "Убрать из закладок мира" : "Добавить в закладки мира"} className={`btn ${pinned ? "" : "btn-ghost"}`} disabled={pending} onClick={() => start(toggle)}>
      {pending ? "…" : pinned ? "✓ В закладках" : <><Ico e="🔖" /> {"В закладки"}</>}
    </button>
  );
}
