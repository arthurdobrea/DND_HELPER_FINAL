"use client";

import { Ico } from "@/components/Ico";
import { useTransition } from "react";
import { deleteBook, renameBook } from "@/app/actions";

export function BookActions({ id, title }: { id: number; title: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-1">
      <button
        className="btn h-9 w-9 !p-0"
        disabled={pending}
        onClick={() => {
          const t = prompt("Новое название", title);
          if (t) start(() => renameBook(id, t));
        }}
      >
        <Ico e="✏️" />
      </button>
      <button
        className="btn btn-danger h-9 w-9 !p-0"
        disabled={pending}
        onClick={() => confirm(`Удалить «${title}» вместе с закладками?`) && start(() => deleteBook(id))}
      >
        <Ico e="🗑" />
      </button>
    </div>
  );
}
