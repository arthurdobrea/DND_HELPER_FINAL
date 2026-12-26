"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { deletePicture, showPicture } from "@/app/show/actions";
import { Ico } from "@/components/Ico";

/** Длинная сторона картинки: телефону больше не нужно, а по Wi-Fi она доходит сразу. */
const MAX_SIDE = 1600;

/** Уменьшить картинку и отдать серверу. show — сразу показать игрокам. Ошибка — исключение с текстом. */
export async function sendPicture(pic: HTMLImageElement | HTMLCanvasElement | ImageBitmap, title: string, src: string, show: boolean) {
  const [w, h] = pic instanceof HTMLImageElement ? [pic.naturalWidth, pic.naturalHeight] : [pic.width, pic.height];
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff"; // у JPEG нет прозрачности
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(pic, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
  if (!blob) throw new Error("Не удалось прочитать картинку");
  const r = await fetch("/api/show/upload", {
    method: "PUT",
    body: blob,
    headers: { "Content-Type": "image/jpeg", "x-title": encodeURIComponent(title), "x-src": src, ...(show ? { "x-show": "1" } : {}) },
  });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Ошибка ${r.status}`);
}

/** «Показать игрокам» у карты или фото. find — картинка на странице. */
export function ShowButton({ find, title, src, className = "btn" }: { find: () => HTMLImageElement | HTMLCanvasElement | null | undefined; title: string; src: string; className?: string }) {
  const [state, setState] = useState<"" | "busy" | "done" | "fail">("");
  return (
    <button
      type="button"
      className={className}
      disabled={state === "busy"}
      title="Картинка откроется на телефонах игроков. Убрать её — на странице «Показ»"
      onClick={async () => {
        const pic = find();
        if (!pic) return;
        setState("busy");
        try {
          await sendPicture(pic, title, src, true);
          setState("done");
        } catch {
          setState("fail");
        }
        setTimeout(() => setState(""), 2500);
      }}
    >
      <Ico n="phone" /> {{ "": "Показать игрокам", busy: "Отправляю…", done: "Показано", fail: "Не вышло" }[state]}
    </button>
  );
}

export type Picture = { id: number; title: string; file: string; shown: boolean };

/** Страница «Показ»: загрузка и подготовленные картинки. */
export function PictureBoard({ list }: { list: Picture[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const now = list.find((p) => p.shown);

  async function pick(files: File[]) {
    setBusy(true);
    setError("");
    try {
      for (const f of files) {
        const pic = await createImageBitmap(f).catch(() => null);
        if (!pic) throw new Error(`«${f.name}» — не картинка`);
        await sendPicture(pic, f.name.replace(/\.[a-z0-9]+$/i, ""), "", false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить");
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void pick([...(e.target.files ?? [])])} />
        <button type="button" className={`btn min-h-11 px-4 ${now ? "" : "btn-primary"}`} disabled={busy} onClick={() => input.current?.click()}>
          <Ico n="plus" /> {busy ? "Загружаю…" : "Добавить картинки"}
        </button>
        {now && (
          <button type="button" className="btn btn-primary min-h-11 px-4" disabled={pending} onClick={() => start(() => showPicture(null))}>
            Убрать с телефонов
          </button>
        )}
        <span role="status" className={error ? "text-blood" : "text-muted"}>
          {error || (now ? `Игроки видят: ${now.title || "картинку без названия"}` : "")}
        </span>
      </div>
      {list.length === 0 ? (
        <p className="card p-6 text-muted">Пока пусто. Добавьте портрет, письмо или рисунок места заранее, а за столом покажите одной кнопкой. Карту и фото с метки можно показать прямо со страницы карты.</p>
      ) : (
        <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr))]">
          {list.map((p) => (
            <li key={p.id} className={`card flex flex-col overflow-hidden ${p.shown ? "!border-accent ring-2 ring-accent" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/show/${p.id}?v=${p.file}`} alt="" loading="lazy" className="h-48 w-full bg-well object-contain" />
              <div className="flex flex-1 flex-col gap-2 p-3">
                <b className="break-words text-lg leading-tight">{p.title || "Без названия"}</b>
                <div className="mt-auto flex gap-2">
                  <button type="button" className="btn flex-1" disabled={pending} onClick={() => start(() => showPicture(p.shown ? null : p.id))}>
                    {p.shown ? "Убрать" : "Показать"}
                  </button>
                  <button type="button" className="btn btn-danger" aria-label={`Удалить «${p.title}»`} disabled={pending} onClick={() => confirm(`Удалить картинку «${p.title}»?`) && start(() => deletePicture(p.id))}>
                    <Ico n="trash" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
