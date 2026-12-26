"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { deletePicture, showPicture, showPortrait } from "@/app/show/actions";
import { Ico } from "@/components/Ico";
import { sendPicture } from "@/components/ShowPicture";

/** Портрет NPC: загрузить и показать игрокам, с именем или без него. picture — картинка из «Показа». */
export function Portrait({ npcId, name, picture }: { npcId: number; name: string; picture: { id: number; file: string; shown: boolean } | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    setError("");
    try {
      const pic = await createImageBitmap(f).catch(() => null);
      if (!pic) throw new Error("Это не картинка");
      await sendPicture(pic, name, `npc:${npcId}`, false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить");
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <section className="no-print card mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-[46rem] flex-wrap items-center gap-4 p-4">
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void upload(e.target.files?.[0])} />
      {picture && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/show/${picture.id}?v=${picture.file}`} alt={`Портрет: ${name}`} className="h-32 w-32 rounded-2xl bg-well object-cover object-top" />
      )}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {!picture && <p className="w-full text-muted">Добавьте портрет, и его можно будет показать игрокам одной кнопкой.</p>}
        {picture?.shown ? (
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => start(() => showPicture(null))}>Убрать с телефонов</button>
        ) : picture ? (
          <>
            <button type="button" className="btn btn-primary" disabled={pending} onClick={() => start(() => showPortrait(npcId, false))}><Ico n="phone" /> Показать игрокам</button>
            <button type="button" className="btn" disabled={pending} onClick={() => start(() => showPortrait(npcId, true))}>Показать с именем</button>
          </>
        ) : null}
        <button type="button" className={`btn ${picture ? "btn-ghost" : "btn-primary"}`} disabled={busy} onClick={() => input.current?.click()}>
          <Ico n="camera" /> {busy ? "Загружаю…" : picture ? "Заменить" : "Добавить портрет"}
        </button>
        {picture && (
          <button type="button" className="btn btn-ghost btn-danger" aria-label="Удалить портрет" disabled={pending} onClick={() => confirm("Удалить портрет?") && start(() => deletePicture(picture.id))}><Ico n="trash" /></button>
        )}
        {error && <span role="alert" className="text-blood">{error}</span>}
      </div>
    </section>
  );
}
