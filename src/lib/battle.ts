/** Трекер боя: модель состояния и чистые операции над ним (без серверных зависимостей). */

export type Coins = { cp: number; sp: number; ep: number; gp: number; pp: number };
/** givenTo — имя героя, которому мастер уже отдал вещь (не выдать дважды). */
export type LootItem = { key: string; name: string; rarity: string | null; price: number | null; givenTo?: string };
/** Добыча с поверженного монстра: монеты, вещи из каталога и трофеи (части тела, мелочи). */
/** shared — выложена игрокам на делёж: раздаётся там, а не из боя. */
export type Loot = { coins: Coins; items: LootItem[]; trophies: string[]; shared?: boolean };

export type Combatant = {
  id: string;
  kind: "monster" | "hero" | "npc";
  name: string;
  /** Ключ монстра в каталоге (для монстров и NPC) — по нему открывается статблок. */
  refKey: string;
  /** id листа персонажа (герой или NPC) — для ссылки на лист; 0, если нет. */
  sheetId: number;
  /** Инициатива — только у героев и союзников; у врагов всегда null, у них номера. */
  init: number | null;
  /** Номер фигурки на столе — только у врагов. */
  num?: number;
  dex: number;
  ac: number;
  hp: number;
  hpMax: number;
  conditions: string[];
  note: string;
  cr: number;
  type: string;
  loot: Loot | null;
  /** Сторона в бою; если не задана — герои и NPC за игроков, монстры против них. */
  side?: "ally" | "enemy";
  /** Потрачено: ключ из usesOf → сколько раз. */
  spent?: Record<string, number>;
  /** Для итога боя: сколько урона и лечения получил и сколько раз падал. */
  taken?: number;
  healed?: number;
  downs?: number;
};

/** Подкрепление: ждёт своего часа, в списке участников его ещё нет. */
export type Wave = { id: string; name: string; units: Combatant[] };

export const sideOf = (c: Pick<Combatant, "kind" | "side">): "ally" | "enemy" => c.side ?? (c.kind === "monster" ? "enemy" : "ally");

export const isEnemy = (c: Pick<Combatant, "kind" | "side">) => c.kind !== "hero" && sideOf(c) === "enemy";

/** Имя для мастера: у врага впереди номер фигурки — «№3 Goblin». */
export const titleOf = (c: Pick<Combatant, "name" | "num">) => (c.num ? `№${c.num} ${c.name}` : c.name);

/** Враг глазами игрока: имени нет, только «Цель N» (N — номер фигурки), и сколько урона он получил. */
export const enemyView = (c: Pick<Combatant, "num" | "hp" | "hpMax">) => ({ name: `Цель ${c.num}`, damage: Math.max(0, c.hpMax - Math.max(0, c.hp)) });

export type Battle = {
  /** Начат: игроки видят бой на телефонах. Ходов и раундов нет — их ведёт мастер за столом. */
  started: boolean;
  combatants: Combatant[];
  /** Журнал боя, новые записи в конце. Последнюю можно отменить. */
  log?: LogEntry[];
  waves?: Wave[];
};

/** Запись журнала и как вернуть всё назад: прежние значения полей, кого вернуть и кого убрать. */
export type LogEntry = { at: number; text: string; undo: { set: Record<string, Partial<Combatant>>; back: Combatant[]; drop: string[]; waves?: Wave[] } };
const LOG_KEEP = 30;

/** next с записью в журнале: что изменилось с prev, находится само. */
export function withLog(prev: Battle, next: Battle, text: string, at = Date.now()): Battle {
  const before = new Map(prev.combatants.map((c) => [c.id, c]));
  const after = new Set(next.combatants.map((c) => c.id));
  const set: LogEntry["undo"]["set"] = {};
  for (const c of next.combatants) {
    const old = before.get(c.id);
    if (!old) continue;
    // null вместо undefined: журнал хранится в JSON, а там undefined пропал бы.
    const diff = (Object.keys({ ...old, ...c }) as (keyof Combatant)[]).filter((k) => JSON.stringify(old[k]) !== JSON.stringify(c[k])).map((k) => [k, old[k] ?? null]);
    if (diff.length) set[c.id] = Object.fromEntries(diff);
  }
  const entry: LogEntry = {
    at,
    text,
    undo: {
      set,
      back: prev.combatants.filter((c) => !after.has(c.id)),
      drop: next.combatants.filter((c) => !before.has(c.id)).map((c) => c.id),
      ...(JSON.stringify(prev.waves ?? []) === JSON.stringify(next.waves ?? []) ? {} : { waves: prev.waves ?? [] }),
    },
  };
  return { ...next, log: [...(prev.log ?? []), entry].slice(-LOG_KEEP) };
}

/** Отменить последнюю запись журнала. Остальное (заметки, номера, отданные вещи) остаётся как есть. */
export function undoLast(b: Battle): Battle {
  const last = b.log?.at(-1);
  if (!last) return b;
  const { set, back, drop, waves } = last.undo;
  const kept = b.combatants
    .filter((c) => !drop.includes(c.id))
    .map((c) => (set[c.id] ? { ...c, ...set[c.id] } : c))
    // Ожившему добыча не нужна: она выпала уже после записи в журнал.
    .map((c) => (c.hp > 0 && c.loot ? { ...c, loot: null } : c));
  return { ...b, combatants: [...kept, ...back.filter((x) => !kept.some((c) => c.id === x.id))], log: b.log!.slice(0, -1), ...(waves ? { waves } : {}) };
}

/** Новые хиты и учёт для итога боя. */
export function withHp(c: Combatant, hp: number): Partial<Combatant> {
  const [was, now] = [Math.max(0, c.hp), Math.max(0, hp)];
  return {
    hp,
    ...(now < was ? { taken: (c.taken ?? 0) + was - now } : {}),
    ...(now > was ? { healed: (c.healed ?? 0) + now - was } : {}),
    ...(was > 0 && now === 0 ? { downs: (c.downs ?? 0) + 1 } : {}),
  };
}

/** Сл спасброска концентрации от урона: половина, но не меньше 10 и не больше 30. */
export const concentrationDc = (damage: number) => Math.min(30, Math.max(10, Math.floor(damage / 2)));

/** Подкрепление выходит на поле. Номера фигурок раздаст numberEnemies. Не помещается — null. */
export function releaseWave(b: Battle, id: string): Battle | null {
  const wave = b.waves?.find((w) => w.id === id);
  if (!wave) return b;
  if (b.combatants.length + wave.units.length > MAX_COMBATANTS) return null;
  return { ...b, combatants: [...b.combatants, ...wave.units.map((u) => ({ ...u, id: uid() }))], waves: b.waves!.filter((w) => w.id !== id) };
}

/** Добыча поверженных, которую ещё не выложили и не раздали. */
export function lootLeft(b: Battle): Loot {
  const loot = b.combatants.filter((c) => c.kind === "monster" && isDown(c) && c.loot && !c.loot.shared).map((c) => c.loot!);
  return { coins: loot.reduce((n, l) => addCoins(n, l.coins), noCoins()), items: loot.flatMap((l) => l.items.filter((i) => !i.givenTo)), trophies: loot.flatMap((l) => l.trophies) };
}

export const MAX_COMBATANTS = 60;
const MAX_WAVES = 10;

export const emptyBattle = (): Battle => ({ started: false, combatants: [] });

export const CONDITIONS = [
  "Ослеплён", "Очарован", "Оглох", "Напуган", "Схвачен", "Недееспособен", "Невидим", "Парализован",
  "Окаменел", "Отравлен", "Сбит с ног", "Скован", "Оглушён", "Без сознания", "Истощён", "Концентрация",
] as const;

export const isDown = (c: Combatant) => c.hp <= 0;

/** Порядок в списке: герои и союзники по инициативе (затем по ловкости и имени), за ними враги по номерам фигурок. */
export function ordered(list: Combatant[]): Combatant[] {
  return [...list].sort((a, b) => {
    if (isEnemy(a) !== isEnemy(b)) return isEnemy(a) ? 1 : -1;
    if (isEnemy(a)) return (a.num ?? 0) - (b.num ?? 0);
    return (b.init ?? -Infinity) - (a.init ?? -Infinity) || b.dex - a.dex || a.name.localeCompare(b.name, "ru");
  });
}

/**
 * Врагам — номера фигурок и никакой инициативы; у остальных номера нет. Новому — следующий после последнего:
 * номер даётся один раз и не сдвигается, когда других убирают, иначе у игроков съехали бы «Цели».
 */
export function numberEnemies(b: Battle): Battle {
  let last = Math.max(0, ...b.combatants.map((c) => (isEnemy(c) ? (c.num ?? 0) : 0)));
  return { ...b, combatants: b.combatants.map((c) => (isEnemy(c) ? { ...c, init: null, num: c.num || ++last } : { ...c, num: undefined })) };
}

/** Поставить врагу номер фигурки. Номер занят другим врагом — они меняются номерами. */
export function setNumber(b: Battle, id: string, num: number): Battle {
  const old = b.combatants.find((c) => c.id === id)?.num;
  return { ...b, combatants: b.combatants.map((c) => (c.id === id ? { ...c, num } : isEnemy(c) && c.num === num ? { ...c, num: old } : c)) };
}

export const mod = (score: number) => Math.floor((score - 10) / 2);
export const d20 = (rand: () => number = Math.random) => 1 + Math.floor(rand() * 20);

/**
 * Бросок инициативы: d20 + модификатор ловкости. "allies" — NPC и существам на стороне игроков, у кого её ещё нет;
 * "all" — им и героям, заново. Врагам не бросаем: у них номера.
 */
export function rollInitiative(b: Battle, scope: "allies" | "all", rand: () => number = Math.random): Battle {
  return {
    ...b,
    combatants: b.combatants.map((c) => {
      if (isEnemy(c) || (scope === "allies" && (c.init !== null || c.kind === "hero"))) return c;
      return { ...c, init: d20(rand) + c.dex };
    }),
  };
}

export const uid = () => Math.random().toString(36).slice(2, 10);

/** Суммарные монеты в золотых. */
export const coinsToGp = (c: Coins) => c.cp / 100 + c.sp / 10 + c.ep / 2 + c.gp + c.pp * 10;

export const addCoins = (a: Coins, b: Coins): Coins => ({ cp: a.cp + b.cp, sp: a.sp + b.sp, ep: a.ep + b.ep, gp: a.gp + b.gp, pp: a.pp + b.pp });
export const noCoins = (): Coins => ({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 });

export function coinsText(c: Coins): string {
  const parts = ([["pp", "пм"], ["gp", "зм"], ["ep", "эм"], ["sp", "см"], ["cp", "мм"]] as const)
    .filter(([k]) => c[k] > 0)
    .map(([k, l]) => `${c[k]} ${l}`);
  return parts.length ? parts.join(", ") : "—";
}

/** Приводит присланное клиентом состояние к безопасному виду (длины и типы). */
export function sanitizeBattle(raw: unknown): Battle {
  const b = (raw ?? {}) as Partial<Battle>;
  const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const str = (v: unknown, n: number) => String(v ?? "").slice(0, n);
  const coins = (c: Partial<Coins> | undefined): Coins => ({ cp: num(c?.cp), sp: num(c?.sp), ep: num(c?.ep), gp: num(c?.gp), pp: num(c?.pp) });
  const clean = (raw: unknown): Combatant[] =>
    (Array.isArray(raw) ? (raw as Partial<Combatant>[]) : []).slice(0, MAX_COMBATANTS).map((c) => ({
      id: str(c.id, 20) || uid(),
      kind: c.kind === "hero" || c.kind === "npc" ? c.kind : "monster",
      name: str(c.name, 80) || "Без имени",
      refKey: str(c.refKey, 120),
      sheetId: Math.max(0, Math.floor(num(c.sheetId))),
      init: c.init === null || c.init === undefined ? null : Math.round(num(c.init)),
      num: Math.max(0, Math.min(999, Math.floor(num(c.num)))) || undefined,
      dex: Math.round(num(c.dex)),
      ac: Math.max(0, Math.round(num(c.ac, 10))),
      hp: Math.max(-999, Math.round(num(c.hp))),
      hpMax: Math.max(1, Math.round(num(c.hpMax, 1))),
      conditions: (Array.isArray(c.conditions) ? c.conditions : []).map((x) => str(x, 30)).slice(0, 20),
      note: str(c.note, 300),
      cr: num(c.cr),
      type: str(c.type, 30),
      side: c.side === "ally" || c.side === "enemy" ? c.side : undefined,
      ...(c.spent && typeof c.spent === "object"
        ? { spent: Object.fromEntries(Object.entries(c.spent).slice(0, 40).map(([k, v]) => [str(k, 20), Math.max(0, Math.min(9, Math.floor(num(v))))] as const).filter(([, v]) => v > 0)) }
        : {}),
      ...Object.fromEntries((["taken", "healed", "downs"] as const).map((k) => [k, Math.max(0, Math.round(num(c[k])))] as const).filter(([, v]) => v > 0)),
      loot: c.loot
        ? {
            coins: coins(c.loot.coins),
            items: (Array.isArray(c.loot.items) ? c.loot.items : []).slice(0, 10).map((i) => ({
              key: str(i.key, 120),
              name: str(i.name, 120),
              rarity: i.rarity ? str(i.rarity, 20) : null,
              price: typeof i.price === "number" ? i.price : null,
              ...(i.givenTo ? { givenTo: str(i.givenTo, 120) } : {}),
            })),
            trophies: (Array.isArray(c.loot.trophies) ? c.loot.trophies : []).slice(0, 10).map((t) => str(t, 120)),
            ...(c.loot.shared ? { shared: true } : {}),
          }
        : null,
    }));
  const cleanWaves = (raw: unknown): Wave[] =>
    (Array.isArray(raw) ? (raw as Partial<Wave>[]) : []).slice(0, MAX_WAVES).map((w) => ({ id: str(w?.id, 20) || uid(), name: str(w?.name, 60) || "Подкрепление", units: clean(w?.units) })).filter((w) => w.units.length > 0);
  const waves = cleanWaves(b.waves);
  const log = (Array.isArray(b.log) ? b.log : []).slice(-LOG_KEEP).map((e): LogEntry => ({
    at: num(e?.at),
    text: str(e?.text, 200),
    undo: {
      set: e?.undo?.set && typeof e.undo.set === "object" ? e.undo.set : {},
      back: clean(e?.undo?.back),
      drop: (Array.isArray(e?.undo?.drop) ? e.undo.drop : []).map((x) => str(x, 20)),
      ...(e?.undo?.waves ? { waves: cleanWaves(e.undo.waves) } : {}),
    },
  }));
  return { ...numberEnemies({ started: !!b.started, combatants: clean(b.combatants) }), ...(log.length ? { log } : {}), ...(waves.length ? { waves } : {}) };
}
