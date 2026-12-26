"use client";

import { useState, useTransition } from "react";
import { backupNow, hideRepairNotice, restore } from "@/app/backup/actions";
import { Ico } from "@/components/Ico";
import type { Backup } from "@/lib/backup";

/** Время показываем по часам браузера: у сервера в Docker свой часовой пояс. */
const When = ({ at }: { at: number }) => <span suppressHydrationWarning>{new Date(at).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</span>;

export function BackupList({ list }: { list: Backup[] }) {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState("");
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary min-h-11 px-4" disabled={pending} onClick={() => start(backupNow)}>
          <Ico n="save" /> {pending ? "Подождите…" : "Сделать копию сейчас"}
        </button>
        <span role="status" className="text-muted">{said}</span>
      </div>
      <ul className="card divide-y divide-border">
        {list.map((b) => (
          <li key={b.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <span className="min-w-0 flex-[1_1_14rem] leading-tight">
              <b className="block text-lg"><When at={b.at} /></b>
              <span className="text-sm text-muted">{b.reason || "Копия"}, {Math.max(1, Math.round(b.bytes / 1024 / 1024))} МБ</span>
            </span>
            <button
              type="button"
              className="btn"
              disabled={pending}
              onClick={() =>
                confirm("Вернуть все миры, героев и заметки к этому моменту? То, что есть сейчас, сначала сохранится отдельной копией.") &&
                start(async () => setSaid((await restore(b.name)) ?? "Данные восстановлены"))
              }
            >
              <Ico n="back" /> Восстановить
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="p-5 text-muted">Копий пока нет. Первая появится при следующем запуске сервера.</li>}
      </ul>
    </>
  );
}

export function RepairNotice({ from }: { from: number }) {
  return (
    <div role="alert" className="card mb-4 flex flex-wrap items-center gap-3 !border-[#f3b562] p-4">
      <p className="min-w-0 flex-[1_1_20rem]">
        <b>Файл с данными был повреждён.</b> Сервер взял копию от <When at={from} />. Записанное позже могло не сохраниться. Испорченный файл лежит в папке data.
      </p>
      <button type="button" className="btn" onClick={() => void hideRepairNotice()}>Понятно</button>
    </div>
  );
}
