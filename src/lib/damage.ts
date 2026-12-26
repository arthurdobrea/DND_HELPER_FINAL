/** Урон по существу с учётом его сопротивлений, иммунитетов и уязвимостей — по строкам статблока. */
import { DAMAGE_TYPES } from "@/lib/catalog/labels";

/** Строки статблока; у существ из Кузницы и сборщика они бывают по-русски. */
export type Defenses = { damage_vulnerabilities?: string; damage_resistances?: string; damage_immunities?: string };

const RU: Record<string, RegExp> = {
  acid: /кислот/, bludgeoning: /дробящ/, cold: /холод/, fire: /огон|огн/, force: /силов/, lightning: /электр|молни/, necrotic: /некрот/,
  piercing: /колющ/, poison: /(^|[^а-я])яд/, psychic: /псих/, radiant: /излуч|сияни/, slashing: /рубящ/, thunder: /звук|гром/,
};
const PHYSICAL = ["bludgeoning", "piercing", "slashing"];
const NONMAGIC = /non-?magic|немагич/;

type Match = "yes" | "weapon" | null;

/** Упомянут ли тип урона: yes — всегда, weapon — только от обычного (не магического) оружия. */
function match(line: string | undefined, type: string): Match {
  let found: Match = null;
  for (const part of (line ?? "").toLowerCase().replaceAll("&amp;", "and").split(";")) {
    const nonmagic = NONMAGIC.test(part);
    // «Колющий от магического оружия в руках доброго существа» — такое условие решает мастер.
    if (!nonmagic && /from magic|от магич/.test(part)) continue;
    const physical = PHYSICAL.includes(type);
    // «damage from nonmagical weapons» и «b/p/s» — все три физических типа без перечисления.
    const every = physical && (part.includes("b/p/s") || (nonmagic && !PHYSICAL.some((t) => part.includes(t) || RU[t].test(part))));
    const named = every || new RegExp(`\\b${type}\\b`).test(part) || RU[type]?.test(part);
    if (!named) continue;
    if (!nonmagic || !physical) return "yes";
    found = "weapon";
  }
  return found;
}

/** Как существо переносит каждый тип урона: 0 — иммунитет, 0.5 — сопротивление, 2 — уязвимость, 1 — обычно (в том числе оба сразу). */
export function damageFactor(d: Defenses, type: string, magicWeapon: boolean): 0 | 0.5 | 1 | 2 {
  const hit = (line: string | undefined) => {
    const m = match(line, type);
    return m === "yes" || (m === "weapon" && !magicWeapon);
  };
  if (hit(d.damage_immunities)) return 0;
  const [half, double] = [hit(d.damage_resistances), hit(d.damage_vulnerabilities)];
  return half === double ? 1 : half ? 0.5 : 2;
}

/** Окаменевший сопротивляется любому урону. */
export const petrified = (d: Defenses): Defenses => ({ ...d, damage_resistances: Object.keys(DAMAGE_TYPES).join(", ") });

/** Есть ли разница, магическое ли оружие. */
export const weaponMatters = (d: Defenses) => PHYSICAL.some((t) => [d.damage_immunities, d.damage_resistances, d.damage_vulnerabilities].some((l) => match(l, t) === "weapon"));

export const applyFactor = (n: number, f: number) => Math.floor(n * f);

export const FACTOR_TEXT: Record<string, string> = { "0": "иммунитет", "0.5": "сопротивление", "2": "уязвимость" };
