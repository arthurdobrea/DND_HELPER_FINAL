/** Трекер боя: модель состояния и чистые операции над ним (без серверных зависимостей). */

export type Coins = { cp: number; sp: number; ep: number; gp: number; pp: number };
/** givenTo — имя героя, которому мастер уже отдал вещь (не выдать дважды). */
export type LootItem = { key: string; name: string; rarity: string | null; price: number | null; givenTo?: string };
/** Добыча с поверженного монстра: монеты, вещи из каталога и трофеи (части тела, мелочи). */
export type Loot = { coins: Coins; items: LootItem[]; trophies: string[] };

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
};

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
};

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
  const list = Array.isArray(b.combatants) ? b.combatants.slice(0, 60) : [];
  return numberEnemies({
    started: !!b.started,
    combatants: list.map((c) => ({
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
          }
        : null,
    })),
  });
}
