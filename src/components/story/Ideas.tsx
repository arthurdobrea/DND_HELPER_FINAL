"use client";

import { useState, useTransition } from "react";
import { createStoryNote } from "@/app/actions";
import { createLocation, updateLocation } from "@/app/location-actions";
import { Ico } from "@/components/Ico";
import { FOLK, randomName, randomRumor, randomTavern, type FolkKey, type Known, type Sex } from "@/lib/ideas";

const times = <T,>(n: number, f: () => T): T[] => Array.from({ length: n }, f);
const newNames = (folk: FolkKey, sex: Sex) => [...new Set(times(24, () => randomName(folk, sex)))].slice(0, 8);

/** Кнопка, которая один раз сохраняет находку. */
function SaveButton({ label, save }: { label: string; save: () => Promise<unknown> }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn btn-ghost" disabled={pending || done} onClick={() => start(async () => { await save(); setDone(true); })}>
      {done ? "Сохранено" : label}
    </button>
  );
}

/** Имена, таверны и слухи на ходу. До первого нажатия пусто: случайное на сервере и в браузере вышло бы разным. */
export function Ideas({ known }: { known: Known }) {
  const [folk, setFolk] = useState<FolkKey>("human");
  const [sex, setSex] = useState<Sex>("male");
  const [names, setNames] = useState<string[]>([]);
  const [copied, setCopied] = useState("");
  const [taverns, setTaverns] = useState<ReturnType<typeof randomTavern>[]>([]);
  const [rumors, setRumors] = useState<ReturnType<typeof randomRumor>[]>([]);
  const choose = (f: FolkKey, s: Sex) => {
    setFolk(f);
    setSex(s);
    setNames(newNames(f, s));
  };
  const copy = (n: string) => navigator.clipboard?.writeText(n).then(() => setCopied(n)).catch(() => {});
  const more = "btn btn-primary min-h-11 px-4";
  return (
    <div className="grid items-start gap-4 lg:grid-cols-3">
      <section className="card p-4">
        <h2 className="font-display text-2xl">Имена</h2>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(Object.keys(FOLK) as FolkKey[]).map((k) => (
            <button key={k} type="button" aria-pressed={folk === k} className={`chip ${folk === k ? "chip-on" : ""}`} onClick={() => choose(k, sex)}>{FOLK[k].label}</button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <div className="seg">
            <button type="button" data-on={sex === "male"} onClick={() => choose(folk, "male")}>Мужские</button>
            <button type="button" data-on={sex === "female"} onClick={() => choose(folk, "female")}>Женские</button>
          </div>
          <button type="button" className={more} onClick={() => choose(folk, sex)}><Ico n="dice" /> {names.length ? "Ещё" : "Придумать"}</button>
        </div>
        <ul className="mt-2">
          {names.map((n) => (
            <li key={n}>
              <button type="button" className="row-link -mx-3 w-[calc(100%+1.5rem)] text-lg" title="Скопировать" onClick={() => copy(n)}>
                <span className="min-w-0 flex-1 break-words">{n}</span>
                {copied === n && <span className="text-sm text-muted">скопировано</span>}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-4">
        <h2 className="font-display text-2xl">Таверны</h2>
        <button type="button" className={`mt-3 ${more}`} onClick={() => setTaverns(times(3, () => randomTavern()))}><Ico n="dice" /> {taverns.length ? "Ещё" : "Придумать"}</button>
        <ul>
          {taverns.map((t) => (
            <li key={t.name + t.keeper} className="mt-3 border-t border-border pt-3">
              <b className="font-display text-xl">«{t.name}»</b>
              <p className="mt-1">{t.keeper}. Подают: {t.dish}.</p>
              <p className="mt-1 mb-2 text-muted">{t.quirk}</p>
              <SaveButton
                label="В локации"
                save={async () => {
                  const loc = await createLocation(`Таверна «${t.name}»`);
                  if (loc) await updateLocation(loc.id, { summary: `Хозяин: ${t.keeper}.\nПодают: ${t.dish}.\n${t.quirk}` });
                }}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-4">
        <h2 className="font-display text-2xl">Слухи</h2>
        <button type="button" className={`mt-3 ${more}`} onClick={() => setRumors(times(4, () => randomRumor(known)))}><Ico n="dice" /> {rumors.length ? "Ещё" : "Придумать"}</button>
        <ul>
          {rumors.map((r, i) => (
            <li key={r.text + i} className="mt-3 border-t border-border pt-3">
              <p className="text-lg leading-snug">{r.text}</p>
              <p className="mt-1 mb-2 text-sm text-muted">Для вас: {r.truth}</p>
              <SaveButton
                label="В заметки партии"
                save={() => createStoryNote({ characterId: null, kind: "hook", title: r.text.replace(/^[^:]+: /, "Слух: ").slice(0, 120), body: r.text, subject: "", trigger: r.truth, boon: "" })}
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
