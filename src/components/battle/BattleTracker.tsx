"use client";

import { Ico } from "@/components/Ico";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { clearBattle, loadBattle, rollBattleLoot, saveBattle, syncBattleHp } from "@/app/actions";
import { Modal } from "@/components/Modal";
import { HpBar, PageHead, hpColor } from "@/components/PageHead";
import { GiveItemMenu } from "@/components/character/GiveItem";
import type { HeroPick } from "@/lib/heroes";
import { MONSTER_TYPES, RARITIES, RARITY_COLORS, label } from "@/lib/catalog/labels";
import {
  CONDITIONS,
  addCoins,
  coinsText,
  coinsToGp,
  isDown,
  nextTurn,
  noCoins,
  numberEnemies,
  numberedName,
  sideOf,
  ordered,
  rollInitiative,
  startBattle,
  uid,
  type Battle,
  type Combatant,
} from "@/lib/battle";
import { xpForCr } from "@/lib/encounter";
import type { RawMonster } from "@/lib/catalog/monsters";
import { StatBlock } from "@/components/StatBlock";

export type PartyEntry = { id: number; name: string; sub: string; ac: number; hp: number; hpMax: number; initBonus: number; monsterKey: string; cr: number; type: string };

type Hit = { key: string; name: string; type: string; typeLabel: string; cr: number; crLabel: string; hp: number; ac: number; dex: number; source: string; starred?: boolean };

const CR_STEPS = [0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, i) => i + 1)];
const crText = (v: number) => (v === 0.125 ? "1/8" : v === 0.25 ? "1/4" : v === 0.5 ? "1/2" : String(v));

const d20 = () => 1 + Math.floor(Math.random() * 20);

// ---------- Порядок ходов ----------

const KIND_ICON = { hero: "person", npc: "mask", monster: "claw" } as const;

/** Строка порядка ходов. Тот, кто ходит, залит бирюзовым; выбранный (открыт в центре) подсвечен. */
function OrderRow({ c, active, selected, onSelect }: { c: Combatant; active: boolean; selected: boolean; onSelect: () => void }) {
  const down = isDown(c);
  const ally = sideOf(c) === "ally";
  const pct = Math.max(0, Math.min(100, (Math.max(0, c.hp) / c.hpMax) * 100));
  const state = down ? (c.kind === "monster" ? "повержен" : "без сознания") : c.conditions.join(", ") || c.note || (ally ? "союзник" : "враг");
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? "step" : undefined}
        aria-pressed={selected}
        className={`grid w-full grid-cols-[2.6rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-[13px] px-3 py-2.5 text-left transition-colors ${
          active ? "bg-accent text-on-accent" : selected ? "bg-panel-2" : "bg-panel hover:bg-panel-2/70"
        } ${selected && active ? "ring-2 ring-text" : ""} ${down ? "opacity-55" : ""}`}
      >
        <span className="text-center font-display text-[1.7rem] leading-none">{c.init ?? "—"}</span>
        <span className="min-w-0 leading-tight">
          <b className={`block truncate ${down ? "line-through" : ""}`}>{c.name}</b>
          <span className={`flex items-center gap-1.5 text-sm ${active ? "text-on-accent/80" : "text-muted"}`}>
            <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: ally ? "#6fb6ff" : "#ff6b5e", outline: active ? "2px solid #04231b" : undefined }} />
            <span className="truncate">{state}</span>
          </span>
        </span>
        <span className="font-bold">
          {Math.max(0, c.hp)}
          <span className={`font-normal ${active ? "text-on-accent/80" : "text-muted"}`}> / {c.hpMax}</span>
        </span>
        <span className={`col-start-2 col-end-4 h-1.5 overflow-hidden rounded-full ${active ? "bg-on-accent/20" : "bg-white/10"}`}>
          <span className="block h-full rounded-full transition-[width]" style={{ width: `${pct}%`, backgroundColor: active ? "#04231b" : hpColor(pct) }} />
        </span>
      </button>
    </li>
  );
}

// ---------- Выбранный участник ----------

function Focus({
  c,
  onChange,
  onRemove,
  onDuplicate,
}: {
  c: Combatant;
  onChange: (patch: Partial<Combatant>) => void;
  onRemove: () => void;
  onDuplicate: () => void;
}) {
  const [amount, setAmount] = useState("");
  const n = Math.max(0, Math.floor(Number(amount) || 0));
  const ally = sideOf(c) === "ally";
  const pct = Math.max(0, Math.min(100, (Math.max(0, c.hp) / c.hpMax) * 100));
  const sheet = c.kind === "npc" ? `/npcs/${c.sheetId}` : c.kind === "hero" ? `/characters/${c.sheetId}` : null;
  const apply = (sign: -1 | 1) => {
    if (n === 0) return;
    onChange({ hp: Math.max(0, Math.min(c.hpMax, c.hp + sign * n)) });
    setAmount("");
  };
  return (
    <section className="card p-4 sm:p-5" aria-label={`Участник: ${c.name}`}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="mr-auto min-w-0">
          <h2 className="flex items-center gap-2.5 font-display text-[1.8rem] leading-tight">
            <Ico n={KIND_ICON[c.kind]} size={26} className={ally ? "text-[#6fb6ff]" : "text-blood"} />
            <span className="min-w-0 break-words">{c.name}</span>
          </h2>
          <p className="text-muted">
            КД <b className="text-text">{c.ac}</b>
            {c.kind !== "hero" && c.type && `, ${label(MONSTER_TYPES, c.type).toLowerCase()}`}
            {c.kind === "monster" && `, CR ${c.cr < 1 && c.cr > 0 ? `1/${Math.round(1 / c.cr)}` : c.cr}`}
          </p>
        </div>
        {sheet && (
          <Link href={sheet} target="_blank" className="btn">
            <Ico n="file" /> Лист
          </Link>
        )}
        <button type="button" className="btn btn-ghost" onClick={onDuplicate} title="Добавить ещё одного такого же">
          Копия
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => onChange({ side: ally ? "enemy" : "ally" })}>
          {ally ? "Во враги" : "В союзники"}
        </button>
        <button type="button" className="btn btn-ghost btn-danger" onClick={onRemove} title="Убрать из боя">
          Убрать
        </button>
      </div>

      <div className="mt-3 flex items-end gap-3">
        <span className="font-display text-6xl leading-none" style={{ color: hpColor(pct) }}>
          {Math.max(0, c.hp)}
        </span>
        <span className="pb-1 text-lg text-muted">из {c.hpMax} хитов</span>
        <label className="ml-auto flex items-center gap-2 pb-0.5 text-sm text-muted">
          Инициатива
          <input
            value={c.init ?? ""}
            onChange={(e) => onChange({ init: e.target.value.trim() === "" || isNaN(Number(e.target.value)) ? null : Math.round(Number(e.target.value)) })}
            inputMode="numeric"
            placeholder="—"
            className="input h-11 w-16 px-1 py-0 text-center font-display text-xl text-text"
          />
        </label>
      </div>
      <HpBar hp={Math.max(0, c.hp)} max={c.hpMax} className="mt-3" />

      <div className="mt-4 grid grid-cols-[1fr_minmax(5rem,8rem)_1fr] gap-2">
        <button type="button" className="btn min-h-12 bg-blood text-base text-[#2b0503]" onClick={() => apply(-1)} disabled={n === 0}>
          Урон
        </button>
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && apply(e.shiftKey ? 1 : -1)}
          inputMode="numeric"
          placeholder="0"
          className="input min-h-12 text-center text-2xl font-extrabold"
          aria-label="Сколько хитов. Enter наносит урон, Shift+Enter лечит"
        />
        <button type="button" className="btn btn-primary min-h-12 text-base" onClick={() => apply(1)} disabled={n === 0}>
          Лечение
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {[1, 5, 10, 15, 20, 30].map((x) => (
          <button key={x} type="button" className={`chip ${n === x ? "chip-on" : ""}`} onClick={() => setAmount(String(x))}>
            {x}
          </button>
        ))}
        <button type="button" className="chip" onClick={() => onChange({ hp: c.hpMax })}>
          все хиты
        </button>
      </div>

      <h3 className="mt-5 mb-2 font-display text-lg">Состояния</h3>
      <div className="flex flex-wrap gap-1.5">
        {CONDITIONS.map((x) => {
          const on = c.conditions.includes(x);
          return (
            <button key={x} type="button" aria-pressed={on} className={`chip ${on ? "chip-on" : ""}`} onClick={() => onChange({ conditions: on ? c.conditions.filter((y) => y !== x) : [...c.conditions, x] })}>
              {x}
            </button>
          );
        })}
      </div>
      <label className="mt-4 block">
        <span className="mb-1 block text-sm text-muted">Заметка</span>
        <input value={c.note} onChange={(e) => onChange({ note: e.target.value })} placeholder="Позиция, эффект, сколько раундов" maxLength={300} className="input w-full" />
      </label>
    </section>
  );
}

// ---------- Описание монстра ----------

/** Где открыть монстра отдельной страницей: существа Кузницы живут там, остальные — в каталоге. */
const monsterHref = (key: string) => (key.startsWith("forge:") ? `/ai-forge?open=${key.slice(6)}` : `/monsters?open=${encodeURIComponent(key)}`);

type Detail = { key: string; entry?: RawMonster; error?: boolean };

function MonsterDetail({ monsterKey }: { monsterKey: string }) {
  const [res, setRes] = useState<Detail | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    fetch(`/api/monsters/detail?${new URLSearchParams({ key: monsterKey })}`, { signal: ctl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ entry: RawMonster }>) : Promise.reject(new Error("fail"))))
      .then((d) => setRes({ key: monsterKey, entry: d.entry }))
      .catch((e) => {
        if (!ctl.signal.aborted) setRes({ key: monsterKey, error: !!e });
      });
    return () => ctl.abort();
  }, [monsterKey]);

  const cur = res?.key === monsterKey ? res : null;
  if (!cur) return <p className="card p-6 text-center text-muted">Загружаю статблок…</p>;
  if (cur.error || !cur.entry) return <p className="card p-6 text-center text-muted">Статблок не найден: возможно, существо удалили.</p>;
  return (
    <div className="space-y-2">
      <StatBlock m={cur.entry} />
      <div className="flex flex-wrap items-start gap-3 text-sm">
        {cur.entry.desc && (
          <details className="card min-w-0 flex-1 p-3">
            <summary className="text-muted">Описание и лор</summary>
            <div className="mt-2 text-base whitespace-pre-line">{cur.entry.desc.replace(/\\n/g, "\n")}</div>
          </details>
        )}
        {!monsterKey.startsWith("custom:") && (
          <Link href={monsterHref(monsterKey)} target="_blank" className="py-2 text-accent hover:underline">
            {monsterKey.startsWith("forge:") ? "Открыть в Кузнице" : "Открыть в каталоге"}
          </Link>
        )}
      </div>
    </div>
  );
}

// ---------- Панель добавления ----------

function AddPanel({
  heroes,
  npcs,
  onAdd,
}: {
  heroes: PartyEntry[];
  npcs: PartyEntry[];
  onAdd: (items: Omit<Combatant, "id">[]) => void;
}) {
  const [tab, setTab] = useState<"bestiary" | "forge" | "heroes" | "npcs">("bestiary");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [forge, setForge] = useState<Hit[] | null>(null);
  const [count, setCount] = useState(1);
  const [asAlly, setAsAlly] = useState(false);
  const [type, setType] = useState("");
  const [crMin, setCrMin] = useState("");
  const [crMax, setCrMax] = useState("");

  useEffect(() => {
    if (tab !== "bestiary") return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/monsters/search?${new URLSearchParams({ q, type, crMin, crMax })}`, { signal: ctl.signal })
        .then((r) => r.json() as Promise<{ items: Hit[] }>)
        .then((d) => setHits(d.items))
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, type, crMin, crMax, tab]);

  // Список Кузницы читаем при каждом открытии вкладки: существо могли только что создать.
  useEffect(() => {
    if (tab !== "forge") return;
    const ctl = new AbortController();
    fetch("/api/monsters/forge", { signal: ctl.signal })
      .then((r) => r.json() as Promise<{ items: Hit[] }>)
      .then((d) => setForge(d.items))
      .catch(() => {
        if (!ctl.signal.aborted) setForge((f) => f ?? []);
      });
    return () => ctl.abort();
  }, [tab]);

  const needle = q.trim().toLowerCase();
  const shown =
    tab === "forge"
      ? (forge ?? []).filter((h) => (!needle || h.name.toLowerCase().includes(needle)) && (!type || h.type === type) && (crMin === "" || h.cr >= Number(crMin)) && (crMax === "" || h.cr <= Number(crMax)))
      : hits;

  const base = { conditions: [] as string[], note: "", loot: null };
  const monsterFrom = (h: Hit): Omit<Combatant, "id"> => ({
    ...base, kind: "monster", name: h.name, refKey: h.key, sheetId: 0, init: null, dex: Math.floor((h.dex - 10) / 2), ac: h.ac, hp: h.hp, hpMax: h.hp, cr: h.cr, type: h.type, ...(asAlly ? { side: "ally" as const } : {}),
  });
  const partyFrom = (p: PartyEntry, kind: "hero" | "npc"): Omit<Combatant, "id"> => ({
    ...base, kind, name: p.name, refKey: p.monsterKey, sheetId: p.id, init: null, dex: p.initBonus, ac: p.ac, hp: p.hp, hpMax: Math.max(1, p.hpMax), cr: p.cr, type: p.type,
  });

  const tabBtn = (key: typeof tab, text: string) => (
    <button type="button" onClick={() => setTab(key)} data-on={tab === key} className="!px-2">
      {text}
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="seg flex-wrap">
        {tabBtn("bestiary", "Бестиарий")}
        {tabBtn("forge", "Кузница")}
        {tabBtn("heroes", `Герои (${heroes.length})`)}
        {tabBtn("npcs", `NPC (${npcs.length})`)}
      </div>

      {(tab === "bestiary" || tab === "forge") && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder={tab === "forge" ? "Найти среди созданных в Кузнице" : "Найти монстра: goblin, wolf, mage…"} className="input min-w-0 flex-1 py-1.5 text-sm" />
            <label className="flex items-center gap-1.5 text-sm text-muted">
              Сколько:
              <input value={count} onChange={(e) => setCount(Math.min(20, Math.max(1, Math.floor(Number(e.target.value) || 1))))} inputMode="numeric" className="input w-14 py-1 text-center" />
            </label>
            <label className="flex items-center gap-1.5 text-sm text-muted" title="Добавлять монстров как союзников игроков">
              <input type="checkbox" checked={asAlly} onChange={(e) => setAsAlly(e.target.checked)} />
              союзник
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select value={type} onChange={(e) => setType(e.target.value)} className="input min-w-0 flex-1 py-1 text-sm" aria-label="Тип монстра">
              <option value="">Любой тип</option>
              {Object.entries(MONSTER_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-muted">
              CR
              <select value={crMin} onChange={(e) => setCrMin(e.target.value)} className="input w-[4.5rem] py-1 text-sm" aria-label="CR от">
                <option value="">от</option>
                {CR_STEPS.map((v) => (
                  <option key={v} value={v}>
                    {crText(v)}
                  </option>
                ))}
              </select>
              –
              <select value={crMax} onChange={(e) => setCrMax(e.target.value)} className="input w-[4.5rem] py-1 text-sm" aria-label="CR до">
                <option value="">до</option>
                {CR_STEPS.map((v) => (
                  <option key={v} value={v}>
                    {crText(v)}
                  </option>
                ))}
              </select>
            </label>
            {(type || crMin || crMax) && (
              <button
                type="button"
                className="text-xs text-muted hover:text-text"
                onClick={() => {
                  setType("");
                  setCrMin("");
                  setCrMax("");
                }}
              >
                сбросить
              </button>
            )}
          </div>
          <ul className="max-h-[45vh] overflow-y-auto">
            {shown.map((h) => (
              <li key={h.key}>
                <button type="button" onClick={() => onAdd(Array.from({ length: count }, () => monsterFrom(h)))} className="row-link">
                  <span className="w-10 shrink-0 text-center font-display text-xl">{h.crLabel}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {h.starred && <span className="text-accent">★ </span>}
                    {h.name} <span className="text-xs text-muted">· {h.typeLabel} · КД {h.ac} · хиты {h.hp}</span>
                  </span>
                  <span className="text-lg font-bold text-accent">＋{count > 1 ? ` ×${count}` : ""}</span>
                </button>
              </li>
            ))}
            {shown.length === 0 && (
              <li className="p-3 text-center text-sm text-muted">
                {tab !== "forge" || forge?.length ? (
                  "Ничего не найдено"
                ) : forge === null ? (
                  "Загружаю…"
                ) : (
                  <>
                    В Кузнице этого мира пока нет существ. <Link href="/ai-forge" className="text-accent hover:underline">Создать</Link>
                  </>
                )}
              </li>
            )}
          </ul>
        </>
      )}

      {tab === "heroes" && (
        <div className="space-y-2">
          {heroes.length === 0 && <p className="text-sm text-muted">В мире нет героев — создайте их во вкладке «Персонажи».</p>}
          {heroes.length > 0 && (
            <button type="button" className="btn btn-primary w-full" onClick={() => onAdd(heroes.map((h) => partyFrom(h, "hero")))}>
              ＋ Добавить всю партию ({heroes.length})
            </button>
          )}
          <ul className="max-h-[45vh] overflow-y-auto">
            {heroes.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => onAdd([partyFrom(h, "hero")])} className="row-link">
                  <span className="flex-1 truncate">{h.name} <span className="text-xs text-muted">· {h.sub}</span></span>
                  <span className="text-xs text-muted">КД {h.ac} · {h.hp}/{h.hpMax}</span>
                  <span className="text-lg font-bold text-accent">＋</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "npcs" && (
        <ul className="max-h-[45vh] overflow-y-auto">
          {npcs.length === 0 && <li className="p-3 text-sm text-muted">Пока нет NPC — создайте во вкладке «NPC».</li>}
          {npcs.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => onAdd([partyFrom(n, "npc")])} className="row-link">
                <span className="flex-1 truncate">{n.name} <span className="text-xs text-muted">· {n.sub}</span></span>
                <span className="text-xs text-muted">КД {n.ac} · {n.hp}/{n.hpMax}</span>
                <span className="text-lg font-bold text-accent">＋</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------- Трекер ----------

export function BattleTracker({ initial, heroes, npcs, appHeroes = [] }: { initial: Battle; heroes: PartyEntry[]; npcs: PartyEntry[]; appHeroes?: HeroPick[] }) {
  const [battle, setBattle] = useState(initial);
  const [saved, setSaved] = useState(true);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(initial);
  const dirty = useRef(false);
  const [picked, setPicked] = useState<string | null>(null);
  const focusRef = useRef<HTMLDivElement>(null);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(0);

  // Ход могли передать с другой страницы, а браузер — показать сохранённую копию этой: сверяемся с сервером.
  useEffect(() => {
    let stale = false;
    loadBattle()
      .then((b) => {
        if (stale || dirty.current || JSON.stringify(b) === JSON.stringify(latest.current)) return;
        latest.current = b;
        setBattle(b);
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, []);

  function flush() {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    saveBattle(latest.current).then(() => setSaved(!dirty.current));
  }

  function update(fn: (b: Battle) => Battle) {
    const next = numberEnemies(fn(latest.current));
    latest.current = next;
    setBattle(next);
    dirty.current = true;
    setSaved(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 500);
  }

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (dirty.current) saveBattle(latest.current);
    },
    [],
  );

  const patch = (id: string, p: Partial<Combatant>) => update((b) => ({ ...b, combatants: b.combatants.map((c) => (c.id === id ? { ...c, ...p } : c)) }));

  /** Хиты монстра: при падении до 0 выпадает добыча, при воскрешении — сбрасывается. */
  function setHp(c: Combatant, hp: number) {
    const dies = c.kind === "monster" && hp <= 0 && !c.loot;
    patch(c.id, { hp, ...(hp > 0 && c.loot ? { loot: null } : {}) });
    if (dies) {
      rollBattleLoot(c.cr, c.type).then((loot) => update((b) => ({ ...b, combatants: b.combatants.map((x) => (x.id === c.id && isDown(x) && !x.loot ? { ...x, loot } : x)) })));
    }
  }

  function add(items: Omit<Combatant, "id">[]) {
    update((b) => {
      let list = b.combatants;
      const many = items.length > 1 && items.every((i) => i.kind === "monster" && i.refKey === items[0].refKey);
      for (const it of items) {
        const name = it.kind === "monster" ? numberedName(it.name, list, many) : it.name;
        // В идущем бою новый монстр сразу получает инициативу.
        const init = it.init ?? (b.started && it.kind !== "hero" ? d20() + it.dex : null);
        list = [...list, { ...it, name, init, id: uid(), num: undefined }];
      }
      return { ...b, combatants: list };
    });
  }

  const list = ordered(battle.combatants);
  const active = list.find((c) => c.id === battle.activeId);
  // В центре — выбранный участник; пока никого не выбрали, тот, чей ход.
  const focus = list.find((c) => c.id === picked) ?? active ?? list[0];
  const step = () => {
    setPicked(null);
    update(nextTurn);
  };
  const fallen = battle.combatants.filter((c) => c.kind === "monster" && isDown(c));
  const heroCount = battle.combatants.filter((c) => c.kind === "hero").length;
  const xp = fallen.reduce((n, c) => n + xpForCr(c.cr), 0);
  const totalCoins = fallen.reduce((acc, c) => (c.loot ? addCoins(acc, c.loot.coins) : acc), noCoins());
  const allItems = fallen.flatMap((c) => c.loot?.items ?? []);
  const allTrophies = fallen.flatMap((c) => c.loot?.trophies ?? []);
  const monstersAlive = battle.combatants.filter((c) => c.kind === "monster" && !isDown(c)).length;

  function copySummary() {
    const lines = [
      `Добыча (${fallen.length} повержено): ${coinsText(totalCoins)}`,
      ...allItems.map((i) => `• ${i.name}${i.rarity ? ` (${label(RARITIES, i.rarity).toLowerCase()})` : ""}`),
      ...allTrophies.map((t) => `• ${t}`),
      xp ? `Опыт: ${xp}${heroCount ? ` (по ${Math.floor(xp / heroCount)} каждому из ${heroCount})` : ""}` : "",
    ].filter(Boolean);
    navigator.clipboard?.writeText(lines.join("\n")).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  const modal = adding && (
    <Modal title="Добавить в бой" onClose={() => setAdding(false)}>
      <div className="mb-3 flex items-center gap-3">
        <h2 className="font-display text-2xl">Добавить в бой</h2>
        {added > 0 && <span className="text-accent">добавлено: {added}</span>}
        <button type="button" className="btn ml-auto" onClick={() => setAdding(false)}>
          Готово
        </button>
      </div>
      <AddPanel
        heroes={heroes}
        npcs={npcs}
        onAdd={(items) => {
          add(items);
          setAdded((n) => n + items.length);
        }}
      />
    </Modal>
  );
  const openAdd = () => {
    setAdded(0);
    setAdding(true);
  };

  if (list.length === 0)
    return (
      <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
        <PageHead title="Бой" sub="Пока никого. Соберите участников сами или возьмите готовое столкновение." />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary min-h-11 px-4" onClick={openAdd}>
            <Ico n="plus" /> Добавить участников
          </button>
          <Link href="/encounters" className="btn min-h-11 px-4">
            <Ico n="cross" /> К столкновениям
          </Link>
        </div>
        {modal}
      </div>
    );

  return (
    <div className="mx-auto w-full max-w-[110rem] p-4 sm:p-6">
      <PageHead
        title="Бой"
        sub={
          <>
            {battle.started ? `Раунд ${battle.round}${active ? `, ходит ${active.name}` : ""}. ` : "Бой ещё не начат. "}
            Врагов на ногах: {list.filter((c) => sideOf(c) === "enemy" && !isDown(c)).length}. <span className="text-sm">{saved ? "Сохранено" : "Сохраняю…"}</span>
          </>
        }
      >
        <button type="button" className="btn min-h-11" onClick={openAdd}>
          <Ico n="plus" /> Добавить
        </button>
        <button type="button" className="btn min-h-11" onClick={() => update((b) => rollInitiative(b, "monsters"))} title="Бросить d20 + ловкость тем монстрам и NPC, у кого инициативы ещё нет">
          <Ico n="dice" /> Монстрам
        </button>
        <button type="button" className="btn min-h-11" onClick={() => update((b) => rollInitiative(b, "all"))} title="Перебросить инициативу всем, включая героев">
          <Ico n="dice" /> Всем
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-danger min-h-11"
          disabled={pending}
          onClick={() =>
            confirm("Закончить бой и очистить трекер?") &&
            start(async () => {
              await clearBattle();
              latest.current = { started: false, round: 1, activeId: null, combatants: [] };
              setBattle(latest.current);
              dirty.current = false;
            })
          }
        >
          Закончить
        </button>
        {battle.started ? (
          <button type="button" className="btn btn-primary min-h-11 px-5 text-base" onClick={step}>
            Следующий ход
          </button>
        ) : (
          <button type="button" className="btn btn-primary min-h-11 px-5 text-base" onClick={() => update((b) => startBattle(rollInitiative(b, "monsters")))}>
            Начать бой
          </button>
        )}
      </PageHead>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(17rem,4fr)_minmax(0,7fr)] xl:grid-cols-[minmax(18rem,4fr)_minmax(0,7fr)_minmax(15rem,3fr)]">
        <ol className="space-y-1.5" aria-label="Порядок ходов">
          {list.map((c) => (
            <OrderRow key={c.id} c={c} active={battle.started && c.id === battle.activeId} selected={focus?.id === c.id} onSelect={() => {
                setPicked(c.id);
                // На телефоне карточка участника ниже списка: показываем её сразу
                if (window.innerWidth < 768) requestAnimationFrame(() => focusRef.current?.scrollIntoView({ block: "start" }));
              }} />
          ))}
        </ol>

        <div ref={focusRef} className="min-w-0 scroll-mt-20 space-y-4">
          {focus && (
            <>
              <Focus
                key={focus.id}
                c={focus}
                onChange={(p) => ("hp" in p && typeof p.hp === "number" ? setHp(focus, p.hp) : patch(focus.id, p))}
                onRemove={() => {
                  if (!confirm(`Убрать «${focus.name}» из боя?`)) return;
                  setPicked(null);
                  // Уходит тот, чей ход: ход сразу переходит дальше, а не пропадает.
                  update((b) => {
                    const next = b.started && b.activeId === focus.id ? nextTurn(b) : b;
                    return { ...next, combatants: next.combatants.filter((x) => x.id !== focus.id), activeId: next.activeId === focus.id ? null : next.activeId };
                  });
                }}
                onDuplicate={() => add([{ ...focus, name: focus.name.replace(/ \d+$/, ""), init: null, loot: null, hp: focus.hpMax, conditions: [], note: "" }])}
              />
              {focus.kind !== "hero" && focus.refKey && <MonsterDetail monsterKey={focus.refKey} />}
            </>
          )}
        </div>

      {/* ---------- Добыча и опыт ---------- */}
        <aside className="grid content-start gap-3 md:col-span-2 md:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
        <div className="card p-4">
          <h2 className="font-display text-xl">Добыча и опыт</h2>
          {fallen.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Появится, когда упадёт первый враг: монеты, вещь из каталога и трофеи{monstersAlive > 0 ? ` (на ногах: ${monstersAlive})` : ""}.</p>
          ) : (
            <div className="mt-3 space-y-2 text-sm">
              <p>
                Повержено: <b>{fallen.length}</b> · опыт: <b>{xp}</b>
                {heroCount > 0 && <span className="text-muted"> (по {Math.floor(xp / heroCount)} на героя из {heroCount})</span>}
              </p>
              <p>
                Монеты: <b>{coinsText(totalCoins)}</b>
                <span className="text-muted"> ≈ {Math.round(coinsToGp(totalCoins))} зм{heroCount > 0 ? `, по ${Math.floor(coinsToGp(totalCoins) / heroCount)} на героя` : ""}</span>
              </p>
              <button type="button" className="btn w-full py-1.5 text-xs" onClick={copySummary}>
                {copied ? "Скопировано" : "⧉ Скопировать итог"}
              </button>
            </div>
          )}
        </div>

        {fallen.map((c) => (
          <div key={c.id} className="card p-3">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-display text-base"><Ico e="☠" /> {c.name}</span>
              <button
                type="button"
                className="btn px-2 py-0.5 text-xs"
                title="Выбросить добычу заново"
                onClick={() => rollBattleLoot(c.cr, c.type).then((loot) => update((b) => ({ ...b, combatants: b.combatants.map((x) => (x.id === c.id ? { ...x, loot } : x)) })))}
              >
                <Ico e="🎲" />
              </button>
            </div>
            {c.loot ? (
              <ul className="mt-2 space-y-1 text-sm">
                <li><Ico e="🪙" /> {coinsText(c.loot.coins)}</li>
                {c.loot.items.map((i, idx) => (
                  <li key={`${i.key}-${idx}`}>
                    <Link href={`/items?open=${encodeURIComponent(i.key)}`} target="_blank" className={`hover:underline ${i.rarity ? RARITY_COLORS[i.rarity] : ""}`}>
                      <Ico e="🎁" /> {i.name}
                    </Link>
                    <span className="text-xs text-muted">
                      {i.rarity ? ` · ${label(RARITIES, i.rarity).toLowerCase()}` : ""}
                      {i.price ? ` · ≈${i.price} зм` : ""}
                    </span>{" "}
                    {i.givenTo ? (
                      <span className="text-xs text-green-400">отдано: {i.givenTo} ✓</span>
                    ) : (
                      <GiveItemMenu
                        itemKey={i.key}
                        heroes={appHeroes}
                        label="Отдать"
                        onGiven={(h) => update((b) => ({ ...b, combatants: b.combatants.map((x) => (x.id === c.id && x.loot ? { ...x, loot: { ...x.loot, items: x.loot.items.map((y, n) => (n === idx ? { ...y, givenTo: h.name } : y)) } } : x)) }))}
                      />
                    )}
                  </li>
                ))}
                {c.loot.trophies.map((t) => (
                  <li key={t} className="text-muted">
                    <Ico e="🦴" /> {t}
                  </li>
                ))}
                {c.loot.items.length === 0 && c.loot.trophies.length === 0 && <li className="text-xs text-muted">Только монеты.</li>}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-muted">Добыча выпадает…</p>
            )}
          </div>
        ))}

        {battle.combatants.some((c) => c.kind !== "monster") && (
          <button
            type="button"
            className="btn w-full text-sm"
            disabled={pending}
            title="Записать текущие хиты героев и NPC из боя в их листы"
            onClick={() =>
              start(async () => {
                await syncBattleHp(battle.combatants.filter((c) => c.kind !== "monster" && c.sheetId > 0).map((c) => ({ sheetId: c.sheetId, hp: c.hp })));
              })
            }
          >
            <Ico e="💾" /> Хиты героев — в листы
          </button>
        )}
      </aside>
      </div>
      {modal}
    </div>
  );
}
