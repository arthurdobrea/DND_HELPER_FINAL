import type { Item } from "@/lib/catalog";

/**
 * Вещь каталога или Кузницы в формате приложения игрока (Item из Model.kt): с эффектами и зарядами, чтобы надетый
 * доспех менял КД, а у жезла был счётчик. Числа берём из полей каталога и из простых фраз описания («+1 bonus to AC»,
 * «имеет 3 заряда»). Фразу с условием («against ranged attacks», «когда…») пропускаем: лучше без числа, чем с неверным.
 */
type Modify = { type: "modify"; target: { stat: string }; op?: "SET"; value: { flat: number; abilities?: string[]; abilityMax?: number }; filter?: { weapon: string } };
type Effect = { name: string; parts: Modify[] };
export type ClientItem = {
  name: string;
  quantity: number;
  costCp: number;
  weight: number;
  description: string;
  category: "WEAPON" | "ARMOR" | "SHIELD" | "GEAR" | "TOOL" | "CONSUMABLE" | "MAGIC";
  requiresAttunement: boolean;
  chargesMax?: number;
  chargeRecovery?: "DAWN";
  chargeRecoveryDice?: string;
  effects?: Effect[];
  damage?: string;
  damageType?: string;
  versatileDamage?: string;
  properties?: string[];
  rangeNormal?: number;
};

const CATEGORY: Record<string, ClientItem["category"]> = {
  weapon: "WEAPON", armor: "ARMOR", shield: "SHIELD", tools: "TOOL",
  potion: "CONSUMABLE", scroll: "CONSUMABLE", ammunition: "CONSUMABLE", poison: "CONSUMABLE",
};

// ---------- КД ----------

/** У части магических доспехов в каталоге нет КД: берём по названию основы. [название, КД, потолок Ловкости]; -1 — без потолка, 0 — без Ловкости. */
const ARMOR: [RegExp, number, number][] = [
  [/studded leather|проклёпанн|проклепанн/i, 12, -1], [/half[- ]plate|полулат/i, 15, 2], [/chain shirt|кольчужн\S* рубах/i, 13, 2],
  [/chain mail|кольчуг/i, 16, 0], [/scale mail|чешуйчат/i, 14, 2], [/ring mail|колечн/i, 14, 0], [/breastplate|кирас/i, 14, 2],
  [/splint|наборн/i, 17, 0], [/\bplate\b|латы|латный/i, 18, 0], [/padded|стёган|стеган/i, 11, -1], [/\bhide\b|шкурн/i, 12, 2], [/leather|кожан/i, 11, -1],
];
const isShield = (i: Item) => i.category === "shield" || i.armor?.ac === "2" || (i.category === "armor" && /shield|щит/i.test(i.name));

function armorBase(i: Item): Modify | null {
  const set = (flat: number, dexMax: number): Modify => ({
    type: "modify", target: { stat: "AC" }, op: "SET",
    value: { flat, ...(dexMax !== 0 ? { abilities: ["DEX"] } : {}), ...(dexMax > 0 ? { abilityMax: dexMax } : {}) },
  });
  if (isShield(i)) return { type: "modify", target: { stat: "AC" }, value: { flat: 2 } };
  const ac = /^\s*(\d+)(.*)$/.exec(i.armor?.ac ?? "");
  if (ac) return set(Number(ac[1]), /dex|лов/i.test(ac[2]) ? Number(/max\D*(\d+)|макс\D*(\d+)/i.exec(ac[2])?.slice(1).find(Boolean) ?? -1) : 0);
  if (i.category !== "armor") return null;
  const known = ARMOR.find(([re]) => re.test(i.name));
  return known ? set(known[1], known[2]) : null;
}

// ---------- Бонусы из описания ----------

const WORN = /while (?:you(?:'re| are)? )?(?:wear|wearing|hold|holding|wield|wielding|carry|carrying)\b|пока (?:вы )?(?:нос\S+|держ\S+|облачен\S*|(?:он|она|оно|плащ|кольцо|доспех|щит|предмет)\s+(?:надет\S*|на вас))/gi;
const CONDITION = /\b(?:against|if|when|while|until|unless|expend|reaction|action|could|instead|beast|creature|minutes?|hours?|rounds?|turns?|raging|dim light|darkness|once|first|next)\b|(?:^|[\s,(])(?:против|если|когда|пока|потрат\S*|реакци\S*|действи\S*|минут\S*|час(?:а|ов)?|раунд\S*|ход(?:а|у)?|существ\S*|один раз|до (?:конца|начала|следующ\S*))(?=[\s,.)]|$)/i;

function textBonuses(i: Item): Record<string, number> {
  const out: Record<string, number> = {};
  const put = (stat: string, n: number) => { out[stat] ??= n; };
  for (const raw of i.desc.replace(/\\n/g, "\n").split(/(?<=[.!?])\s+|\n/)) {
    const s = raw.replace(WORN, "");
    if (CONDITION.test(s)) continue;
    const m = /\b(?:gains?|have|has|grants?(?: you)?) an? \+(\d) bonus to (.+)/i.exec(s) ?? /\+(\d)\s+(?:бонус\S*\s+)?(к\s.+)/i.exec(s) ?? (/бонус\S*\s+\+(\d)\s+(к\s.+)/i.exec(s));
    if (!m) continue;
    const n = Number(m[1]);
    const what = m[2];
    if (/\b(?:AC|Armor Class)\b|(?:^|\s)КД(?=[\s,.]|$)|класс\S* (?:доспех|защит)\S*/i.test(what)) put("AC", n);
    // «saving throws» без уточнения характеристики: «Dexterity saving throws» — это уже не все спасброски.
    if (/(?:^|and |all )(?:all )?saving throws(?! (?:made )?(?:to|using|of))|(?:к|и|всем|ко всем) (?:всем )?(?:вашим )?спасброскам(?! \p{L})/iu.test(what)) put("SAVE", n);
    if (i.category === "weapon") {
      if (/(?<!spell )attack (?:rolls )?(?:and|rolls)|броск\S* атак/i.test(what)) put("ATTACK", n);
      if (/damage rolls|броск\S* урон|(?:к|и) урону/i.test(what)) put("DAMAGE", n);
    }
  }
  // «Longsword (+1)», «Щит +2»: число в названии, а в описании его нет.
  const plus = Number(/\(?\+(\d)\)?\s*$/.exec(i.name)?.[1] ?? 0);
  if (plus && i.category === "weapon") { put("ATTACK", plus); put("DAMAGE", plus); }
  else if (plus && (i.category === "armor" || isShield(i))) put("AC", plus);
  return out;
}

function effects(i: Item, name: string): Effect[] {
  const base = armorBase(i);
  const bonus = textBonuses(i);
  const mod = (stat: string, extra: object = {}): Modify[] => (bonus[stat] ? [{ type: "modify", target: { stat }, value: { flat: bonus[stat] }, ...extra }] : []);
  const plain = [...(base ? [base] : []), ...mod("AC"), ...mod("SAVE")];
  // Такое имя приложение узнаёт как «бонус оружия» и показывает в своих полях «Бонус к атаке / урону».
  const weapon = [...mod("ATTACK", { filter: { weapon: name } }), ...mod("DAMAGE", { filter: { weapon: name } })];
  return [...(plain.length ? [{ name: "", parts: plain }] : []), ...(weapon.length ? [{ name: `${name}: бонус`, parts: weapon }] : [])];
}

// ---------- Заряды ----------

export function chargesOf(desc: string): Pick<ClientItem, "chargesMax" | "chargeRecovery" | "chargeRecoveryDice"> {
  const max = Number(
    (/\b(?:has|have|with|and|contains?|holds?) (\d+) charges?\b/i.exec(desc) ?? /(?:име\S+|содерж\S+|облада\S+|есть|хранит|у [^.\n]{1,40}?)\s(\d+)\s+заряд/i.exec(desc))?.[1] ?? 0,
  );
  if (!max || max > 100) return {};
  for (const s of desc.split(/(?<=[.!?])\s+|\n/)) {
    const m = /(?:regains?|recovers?)\s+(all|\d+d\d+(?:\s*\+\s*\d+)?|\d+)\b.*charges?/i.exec(s) ?? /восстанавлива\S+\s+(вс\S+|\d+\s*[dкд]\s*\d+(?:\s*\+\s*\d+)?|\d+)/i.exec(s);
    if (!m || !/dawn|daily|dusk|midnight|sunset|рассвет|ежедневн|каждый день|закат|полн?оч/i.test(s)) continue;
    const dice = m[1].replace(/\s+/g, "").replace(/[кд]/i, "d");
    return { chargesMax: max, chargeRecovery: "DAWN", ...(/^\d/.test(dice) ? { chargeRecoveryDice: dice } : {}) };
  }
  return { chargesMax: max };
}

// ---------- Оружие ----------

/** Приложение узнаёт свойства по английским названиям; у вещей Кузницы они русские. Приёмы (Mastery) и «Особое» ему не нужны. */
const PROPERTY: [RegExp, string][] = [
  [/^finesse|фехтов/i, "Finesse"], [/^light|л[её]гк/i, "Light"], [/^heavy|тяж[её]л/i, "Heavy"], [/^thrown|метат/i, "Thrown"], [/^two-handed|двуручн/i, "Two-Handed"],
  [/^versatile|универс/i, "Versatile"], [/^ammunition|боеприп/i, "Ammunition"], [/^reach|досягаем/i, "Reach"], [/^loading|перезаряд/i, "Loading"],
];

function weaponFields(w: NonNullable<Item["weapon"]>): Partial<ClientItem> {
  const found = w.properties.map((p) => ({ name: PROPERTY.find(([re]) => re.test(p.name))?.[1], detail: p.detail ?? "" }));
  const properties = [...new Set(found.flatMap((p) => p.name ?? []))];
  const detail = (name: string) => found.find((p) => p.name === name)?.detail ?? "";
  const versatile = /\d+d\d+/.exec(detail("Versatile").replace(/[кд](?=\d)/gi, "d"))?.[0];
  return {
    damage: w.damage,
    damageType: w.damageType ? w.damageType[0].toUpperCase() + w.damageType.slice(1) : "",
    properties,
    // У метательного дальность не ставим: по ней приложение решает, что оружие стреляет, и считало бы атаку от Ловкости.
    rangeNormal: properties.includes("Ammunition") ? Number(/(\d+)\s*\/\s*\d+/.exec(detail("Ammunition"))?.[1] ?? 80) : 5,
    ...(versatile ? { versatileDamage: versatile } : {}),
  };
}

/** i — вещь как в каталоге (по ней считаем), text — как показать игроку: переведённые название и описание. */
export function clientItem(i: Item, qty: number, text: { name: string; desc: string } = i): ClientItem {
  const category = isShield(i) ? "SHIELD" : (CATEGORY[i.category] ?? (i.weapon ? "WEAPON" : i.armor ? "ARMOR" : i.magic ? "MAGIC" : "GEAR"));
  // Владение оружием и боеприпасы приложение ищет по английскому названию.
  const name = category === "WEAPON" ? i.name : text.name;
  const fx = category === "CONSUMABLE" ? [] : effects(i, name);
  return {
    name,
    quantity: qty,
    costCp: Math.round((i.price ?? 0) * 100),
    weight: i.weight ?? 0,
    description: text.desc.replace(/\\n/g, "\n"),
    category,
    requiresAttunement: i.attunement,
    ...chargesOf(i.desc.replace(/\\n/g, "\n")),
    ...(fx.length ? { effects: fx } : {}),
    ...(i.weapon ? weaponFields(i.weapon) : {}),
  };
}
