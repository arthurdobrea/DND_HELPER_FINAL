import { DAMAGE_TYPES, label } from "@/lib/catalog/labels";
import { signed } from "@/lib/character";

/**
 * Вещи и умения героя из полного файла, который присылает приложение игрока (DnD Tracker): что в руках, что надето,
 * урон, заряды, настройка. Файл пишет телефон, поэтому любое поле может отсутствовать. Значения по умолчанию — как в Model.kt клиента.
 */
export type BagKind = "weapon" | "armor" | "magic" | "potion" | "gear";
export type BagPlace = "main" | "off" | "both" | "armor" | "worn" | "home" | null;

export type BagItem = {
  name: string;
  qty: number;
  kind: BagKind;
  place: BagPlace;
  ranged: boolean;
  /** Коротко, что даёт: «1d8, рубящий», «КД 16», «+1 к КД». Пусто — сказать нечего. */
  gist: string;
  desc: string;
  /** Вес всей стопки, фнт. */
  weight: number;
  costCp: number;
  charges: { left: number; max: number } | null;
  needsAttune: boolean;
  attuned: boolean;
  identified: boolean;
  fresh: boolean;
  /** «от мастера», «дал: Саша» — кто дал; пусто — своя. */
  from: string;
  hoursLeft: number | null;
};
export type HeroResource = { name: string; max: number; left: number };
export type HeroFeature = { name: string; text: string };
/** Зверь или спутник героя: из «Мои существа» или уже в бою (тогда хиты текущие). */
export type HeroCreature = { name: string; ac: number; hp: number; maxHp: number; inBattle: boolean; speeds: string; actions: { name: string; gist: string; text: string }[]; traits: HeroFeature[] };
export type HeroBag = { creatures: HeroCreature[]; items: BagItem[]; resources: HeroResource[]; features: HeroFeature[]; concentration: string; exhaustion: number };

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);

const ABILITY: Record<string, string> = { STR: "СИЛ", DEX: "ЛОВ", CON: "ТЕЛ", INT: "ИНТ", WIS: "МДР", CHA: "ХАР" };
const STAT: Record<string, string> = { AC: "к КД", SAVE: "к спасброскам", ATTACK: "к атаке", DAMAGE: "к урону", SPELL_DC: "к Сл заклинаний", SPELL_ATTACK: "к атаке заклинаниями", SPEED: "к скорости", MAX_HP: "к максимуму хитов", INITIATIVE: "к инициативе" };

/** Понятные числа из эффектов вещи: «КД 11 + ЛОВ», «+1 к КД». Сложные эффекты пропускаем: их объясняет описание. */
function effectGist(effects: unknown): string {
  const out: string[] = [];
  for (const part of list(effects).flatMap((e) => list(e.parts))) {
    const target = obj(part.target);
    const value = obj(part.value);
    const stat = str(target.stat);
    const flat = num(value.flat);
    if (part.type !== "modify" || !STAT[stat]) continue;
    if (stat === "AC" && part.op === "SET") {
      const plus = Array.isArray(value.abilities) ? value.abilities.map((a) => ABILITY[String(a)]).filter(Boolean) : [];
      const cap = typeof value.abilityMax === "number" ? ` (не больше ${value.abilityMax})` : "";
      out.push(`КД ${[flat, ...plus].join(" + ")}${plus.length ? cap : ""}`);
    } else if ((part.op === undefined || part.op === "ADD") && flat !== 0) {
      out.push(`${signed(flat)} ${STAT[stat]}${target.ability ? ` (${ABILITY[str(target.ability)] ?? ""})` : ""}`);
    }
  }
  return [...new Set(out)].join(", ");
}

export const damageType = (t: string) => label(DAMAGE_TYPES, t.toLowerCase()).toLowerCase();

function readItem(r: Raw): BagItem {
  const category = str(r.category);
  const armor = category === "ARMOR" || category === "SHIELD";
  const qty = Math.max(0, num(r.quantity, 1));
  const max = num(r.chargesMax);
  const damage = str(r.damage);
  const props = Array.isArray(r.properties) ? r.properties.map((p) => String(p).toLowerCase()) : [];
  const effects = effectGist(r.effects);
  const hand = str(r.hand);
  const state = str(r.state);
  return {
    name: str(r.name),
    qty,
    kind: category === "WEAPON" ? "weapon" : armor ? "armor" : category === "MAGIC" ? "magic" : category === "CONSUMABLE" ? "potion" : "gear",
    place: state === "HELD" ? (hand === "OFF" ? "off" : hand === "BOTH" ? "both" : "main") : state === "WORN" ? (category === "ARMOR" ? "armor" : "worn") : state === "STORED" ? "home" : null,
    ranged: props.includes("ammunition"),
    gist: [damage && [damage, str(r.damageType) && damageType(str(r.damageType))].filter(Boolean).join(", "), effects].filter(Boolean).join(", "),
    desc: str(r.description),
    weight: num(r.weight) * qty,
    costCp: num(r.costCp),
    charges: max > 0 ? { max, left: Math.max(0, max - num(r.chargesUsed)) } : null,
    needsAttune: r.requiresAttunement === true,
    attuned: r.attuned === true,
    identified: r.identified !== false,
    fresh: r.fresh === true,
    from: str(r.giver) ? `дал: ${str(r.giver)}` : r.fromDm === true ? "от мастера" : "",
    hoursLeft: typeof r.hoursLeft === "number" ? r.hoursLeft : null,
  };
}

const MOVE: Record<string, string> = { WALK: "ходьба", FLY: "полёт", SWIM: "плавание", CLIMB: "лазание", BURROW: "копание" };
function readCreature(r: Raw, inBattle: boolean): HeroCreature {
  return {
    name: str(r.name),
    ac: num(r.ac, 10),
    hp: num(r.hp),
    maxHp: num(r.maxHp),
    inBattle,
    speeds: Object.entries(obj(r.speeds)).map(([k, v]) => `${MOVE[k] ?? k.toLowerCase()} ${num(v)} фт`).join(", "),
    actions: list(r.actions).map((a) => ({
      name: str(a.name),
      gist: [typeof a.attackBonus === "number" && `${signed(a.attackBonus)} попасть`, str(a.dice) && [str(a.dice), str(a.damageType) && damageType(str(a.damageType))].filter(Boolean).join(" ")].filter(Boolean).join(", "),
      text: str(a.text),
    })).filter((a) => a.name),
    traits: list(r.traits).map((t) => ({ name: str(t.name), text: str(t.text) })).filter((t) => t.name),
  };
}

/** null — файла нет или он не читается: тогда страница показывает снаряжение текстом из листа. */
export function readHeroBag(file: string | undefined, prof: number): HeroBag | null {
  let c: Raw;
  try {
    c = obj(obj(JSON.parse(file ?? "")).character);
  } catch {
    return null;
  }
  if (!c.id) return null;
  const fighting = list(c.creatures).filter((x) => str(x.name)).map((x) => readCreature(x, true));
  return {
    // Кто уже в бою, того шаблон из «Мои существа» второй раз не показываем.
    creatures: [...fighting, ...list(c.bestiary).filter((x) => str(x.name) && !fighting.some((f) => f.name === str(x.name))).map((x) => readCreature(x, false))],
    items: list(c.items).filter((i) => str(i.name)).map(readItem),
    resources: list(c.resources)
      .map((r) => {
        const max = r.perProficiency === true ? prof : num(r.max);
        return { name: str(r.name), max, left: Math.max(0, max - num(r.used)) };
      })
      .filter((r) => r.name && r.max > 0),
    features: [...list(c.features), ...list(c.speciesTraits), ...list(c.customFeatures)].map((f) => ({ name: str(f.name), text: str(f.text) })).filter((f) => f.name),
    concentration: str(c.concentration),
    exhaustion: num(c.exhaustion),
  };
}

// ---------- Подписи ----------

const WORDS: Record<string, string> = {
  Barbarian: "Варвар", Bard: "Бард", Cleric: "Жрец", Druid: "Друид", Fighter: "Воин", Monk: "Монах", Paladin: "Паладин", Ranger: "Следопыт", Rogue: "Плут", Sorcerer: "Чародей", Warlock: "Колдун", Wizard: "Волшебник", Artificer: "Изобретатель",
  Human: "Человек", Dwarf: "Дварф", Elf: "Эльф", Halfling: "Полурослик", Dragonborn: "Драконорождённый", Gnome: "Гном", Goliath: "Голиаф", Orc: "Орк", Tiefling: "Тифлинг", Aasimar: "Аасимар",
};
/** «Fighter (Champion)» → «Воин (Champion)»: класс и вид приложение присылает по-английски. */
export const ruWords = (s: string) => s.replace(/[A-Za-z]+/g, (w) => WORDS[w] ?? w);

/** «1d8+3 Slashing» → кубики и тип по-русски; «1+3» без кубиков сразу складываем. */
export function splitDamage(damage: string): { dice: string; type: string } {
  const [dice = "", ...rest] = damage.trim().split(/\s+/);
  const plain = /^(\d+)([+-]\d+)$/.exec(dice);
  return { dice: plain ? String(Math.max(0, Number(plain[1]) + Number(plain[2]))) : dice, type: rest.length ? damageType(rest.join(" ")) : "" };
}
