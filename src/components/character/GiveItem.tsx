"use client";

import { Ico, icoText } from "@/components/Ico";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { findCatalogItems, findCatalogMonsters, giveCreature, giveItem } from "@/app/actions";
import type { HeroPick } from "@/lib/heroes";

/** «🎁 Дать вещь» на карточке героя: вещь из каталога мастера или своя. Приложение игрока положит её в рюкзак. */
export function GiveToHero({ heroId, heroName }: { heroId: number; heroName: string }) {
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ key: string; name: string; rarity: string | null; source: string }[]>([]);
  const [pick, setPick] = useState<{ key: string; name: string } | null>(null);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [weight, setWeight] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("1");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    if (own) return;
    let stale = false;
    const t = setTimeout(() => findCatalogItems(q).then((r) => { if (!stale) setFound(r); }), 250);
    return () => { stale = true; clearTimeout(t); };
  }, [q, own]);

  if (!open) return <button className="btn btn-primary w-full" onClick={() => setOpen(true)}><Ico e="🎁" /> Дать вещь</button>;

  const what = own ? name.trim() : pick?.name;
  const give = () =>
    start(async () => {
      const err = await giveItem(heroId, own ? { name, desc, qty: Number(qty), weight: Number(weight), price: Number(price) } : { key: pick?.key, qty: Number(qty) });
      setMsg(err ?? `Отдано: ${what}${Number(qty) > 1 ? ` ×${qty}` : ""}. Появится у игрока при следующей связи.`);
      if (!err) { setPick(null); setName(""); setDesc(""); setWeight(""); setPrice(""); setQty("1"); }
    });

  return (
    <div className="space-y-2 rounded-md border border-border p-2">
      <div className="flex gap-1">
        <button className={`btn flex-1 text-xs ${own ? "" : "btn-primary"}`} onClick={() => setOwn(false)}>Из каталога</button>
        <button className={`btn flex-1 text-xs ${own ? "btn-primary" : ""}`} onClick={() => setOwn(true)}>Своя вещь</button>
        <button className="btn text-xs" onClick={() => setOpen(false)} title="Закрыть">✕</button>
      </div>
      {own ? (
        <>
          <input className="input w-full" placeholder="Название" value={name} onChange={(e) => setName(e.target.value)} />
          <textarea className="input w-full" rows={2} placeholder="Описание" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <input className="input w-full" type="number" min={0} step={0.1} placeholder="Вес, фнт" value={weight} onChange={(e) => setWeight(e.target.value)} />
          <input className="input w-full" type="number" min={0} step={0.01} placeholder="Цена, зм" value={price} onChange={(e) => setPrice(e.target.value)} />
        </>
      ) : (
        <>
          <input className="input w-full" type="search" placeholder="зелье, меч…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="max-h-40 space-y-1 overflow-y-auto">
            {found.map((i) => (
              <button
                key={i.key}
                className={`block w-full rounded border px-2 py-1 text-left text-sm leading-tight ${pick?.key === i.key ? "border-accent text-accent" : "border-border"}`}
                onClick={() => setPick(i)}
              >
                {i.name}
                <span className="block text-xs text-muted">{i.source}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <label className="flex items-center gap-2 text-sm text-muted">
        Количество
        <input className="input w-20" type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} />
      </label>
      <button className="btn btn-primary w-full" disabled={pending || !what} onClick={give}>
        {pending ? "…" : `Дать ${heroName}`}
      </button>
      {msg && <p className="text-xs text-muted">{msg}</p>}
    </div>
  );
}

/**
 * «🎁 Дать герою ▾» у вещи каталога или добычи: выбрать героя из приложения. onGiven — вещь ушла этому герою.
 * Список — popover: он в верхнем слое страницы, поэтому его не обрезают прокручиваемые колонки и не накрывают соседние списки.
 */
export function GiveItemMenu({ itemKey, heroes, onGiven, label = "🎁 Дать герою", creature = false }: {
  itemKey: string; heroes: HeroPick[]; onGiven?: (hero: HeroPick) => void; label?: string; creature?: boolean;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  // Список стоит на месте, а страница под ним едет: при прокрутке и смене размера окна закрываем.
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!(e.target instanceof Node && menu.current?.contains(e.target))) menu.current?.hidePopover();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  if (heroes.length === 0) return null;

  /** Под кнопкой, а если снизу тесно — над ней; за края экрана не выходит. */
  const place = () => {
    const el = menu.current;
    const b = button.current?.getBoundingClientRect();
    if (!el || !b) return;
    const width = 224, gap = 4, edge = 8;
    const below = window.innerHeight - b.bottom, above = b.top;
    const down = below >= 260 || below >= above;
    el.style.width = `${width}px`;
    el.style.left = `${Math.max(edge, Math.min(b.left, window.innerWidth - width - edge))}px`;
    el.style.top = down ? `${b.bottom + gap}px` : "auto";
    el.style.bottom = down ? "auto" : `${window.innerHeight - b.top + gap}px`;
    el.style.maxHeight = `${(down ? below : above) - gap - edge}px`;
  };

  const give = (h: HeroPick) =>
    start(async () => {
      const err = creature ? await giveCreature(h.id, itemKey) : await giveItem(h.id, { key: itemKey, qty: 1 });
      setMsg(err ?? `Отдано: ${h.name}`);
      if (!err) { menu.current?.hidePopover(); onGiven?.(h); }
    });
  return (
    <span className="inline-block">
      <button className="btn btn-primary text-xs" ref={button} popoverTarget={id} disabled={pending}>{pending ? "…" : <>{icoText(label)} ▾</>}</button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        onBeforeToggle={(e) => e.newState === "open" && place()}
        onToggle={(e) => setOpen(e.newState === "open")}
        className="fixed right-auto m-0 space-y-1 overflow-y-auto rounded-md border border-border bg-panel p-1 text-text shadow-lg"
      >
        {heroes.map((h) => (
          <button key={h.id} className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-panel-2" disabled={pending} onClick={() => give(h)}>
            <i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: h.online ? "#4fd1b0" : "#ff6b5e" }} /> {h.name}
            {!h.online && <span className="block text-xs text-muted">не в сети — получит при подключении</span>}
          </button>
        ))}
        {msg && <p className="px-2 py-1 text-xs text-muted">{msg}</p>}
      </div>
      {msg && !open && <span className="ml-2 text-xs text-muted">{msg}</span>}
    </span>
  );
}

/** «🐾 Дать зверя» на карточке героя: монстр из каталога уходит в «Мои существа» игрока, с атаками и мультиатакой. */
export function GiveCreature({ heroId, heroName }: { heroId: number; heroName: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ key: string; name: string; cr: string; source: string }[]>([]);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!open) return;
    let stale = false;
    const t = setTimeout(() => findCatalogMonsters(q).then((r) => { if (!stale) setFound(r); }), 250);
    return () => { stale = true; clearTimeout(t); };
  }, [q, open]);

  if (!open) return <button className="btn w-full" onClick={() => setOpen(true)}><Ico e="🐾" /> Дать зверя</button>;

  const give = (m: { key: string; name: string }) =>
    start(async () => {
      const err = await giveCreature(heroId, m.key);
      setMsg(err ?? `Отдано: ${m.name}. Появится у ${heroName} в «Мои существа» при следующей связи.`);
    });

  return (
    <div className="space-y-2 rounded-md border border-border p-2">
      <div className="flex gap-1">
        <input className="input w-full" type="search" placeholder="лев, волк…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn text-xs" onClick={() => setOpen(false)} title="Закрыть">✕</button>
      </div>
      <div className="max-h-40 space-y-1 overflow-y-auto">
        {found.map((m) => (
          <button key={m.key} className="block w-full rounded border border-border px-2 py-1 text-left text-sm leading-tight" disabled={pending} onClick={() => give(m)}>
            {m.name} <span className="text-muted">ПО {m.cr}</span>
            <span className="block text-xs text-muted">{m.source}</span>
          </button>
        ))}
      </div>
      {msg && <p className="text-xs text-muted">{msg}</p>}
    </div>
  );
}
