"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { adjustCharacterHp, deleteCharacter, saveCharacter } from "@/app/actions";
import { Ico } from "@/components/Ico";
import type { CharacterSheet } from "@/lib/character";

/** Крупные «Урон» и «Лечение»: уходят на телефон сразу. */
export function HeroHp({ id }: { id: number }) {
  const [amount, setAmount] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const n = parseInt(amount, 10) || 0;
  const apply = (sign: 1 | -1) =>
    start(async () => {
      await adjustCharacterHp(id, sign * n);
      setAmount("");
      router.refresh();
    });
  return (
    <div className="mt-3 grid grid-cols-[minmax(0,1fr)_5.5rem_minmax(0,1fr)] gap-2">
      <button type="button" className="btn min-h-11 bg-blood text-[#2b0503]" disabled={pending || n === 0} onClick={() => apply(-1)}>Урон</button>
      <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder="0" aria-label="Сколько хитов" className="input w-full text-center text-xl font-extrabold" />
      <button type="button" className="btn btn-primary min-h-11" disabled={pending || n === 0} onClick={() => apply(1)}>Лечение</button>
    </div>
  );
}

/** Предыстория: её ведёт мастер, игрок видит её в приложении. Записывается только она, остальной лист не трогаем. */
export function HeroBackstory({ id, sheet }: { id: number; sheet: CharacterSheet }) {
  // null — мастер не правит: показываем то, что пришло с сервера.
  const [draft, setDraft] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const save = () =>
    start(async () => {
      try {
        await saveCharacter(id, { ...sheet, backstory: draft ?? "" }, sheet);
        setFailed(false);
        router.refresh();
        setDraft(null);
      } catch {
        setFailed(true);
      }
    });
  return (
    <section className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-display text-2xl">Предыстория</h2>
        {draft === null ? (
          <button type="button" className="btn" onClick={() => setDraft(sheet.backstory)}><Ico n="edit" /> {sheet.backstory.trim() ? "Изменить" : "Написать"}</button>
        ) : (
          <>
            <button type="button" className="btn btn-ghost" disabled={pending} onClick={() => { setDraft(null); setFailed(false); }}>Отмена</button>
            <button type="button" className="btn btn-primary" disabled={pending} onClick={save}>{pending ? "Сохраняю…" : "Сохранить"}</button>
          </>
        )}
      </div>
      {failed && <p role="alert" className="mt-2 text-blood">Не сохранилось. Текст на месте, попробуйте ещё раз.</p>}
      {draft !== null ? (
        <textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} rows={10} aria-label="Предыстория" className="input mt-3 w-full resize-y" />
      ) : sheet.backstory.trim() ? (
        <p className="mt-2 max-w-[75ch] whitespace-pre-wrap break-words">{sheet.backstory}</p>
      ) : (
        <p className="mt-2 text-muted">Пока пусто. Игрок увидит этот текст у себя в приложении.</p>
      )}
    </section>
  );
}

export function DeleteHero({ id, name }: { id: number; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn btn-ghost btn-danger" disabled={pending} onClick={() => confirm(`Удалить героя «${name}» с сервера? На телефоне игрока он останется.`) && start(() => deleteCharacter(id))}>
      <Ico n="trash" /> Удалить героя
    </button>
  );
}
