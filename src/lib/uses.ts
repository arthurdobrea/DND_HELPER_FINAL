/** Что у существа кончается в бою: легендарные действия, «3 раза в день», «перезарядка 5–6». Берётся из статблока. */

type Ability = { name: string };
export type UseSource = {
  legendary_desc?: string | null;
  actions?: Ability[] | null;
  bonus_actions?: Ability[] | null;
  reactions?: Ability[] | null;
  legendary_actions?: Ability[] | null;
  special_abilities?: Ability[] | null;
};
/** legendary — возвращаются в начале хода существа; roll — бросок d6, вернётся при from и больше; rest — само в бою не вернётся. */
export type Use = { key: string; name: string; max: number; kind: "legendary" | "roll" | "rest"; from?: number };

const SECTIONS = [["special_abilities", "s"], ["actions", "a"], ["bonus_actions", "b"], ["reactions", "r"], ["legendary_actions", "l"]] as const;

/** «Дыхание (перезарядка 5–6)» → сколько раз и как возвращается; null — без ограничений. Статблок бывает и по-русски. */
function limit(name: string): Pick<Use, "max" | "kind" | "from"> | null {
  for (const [, inside] of name.matchAll(/\(([^)]*)\)/g)) {
    const roll = /(?:recharges?|перезарядка|восстановление)\s*:?\s*(\d)/i.exec(inside);
    if (roll) return { max: 1, kind: "roll", from: Number(roll[1]) };
    const times = /(\d+)\s*(?:\/|раза?\s+в)\s*(?:day|rest|hour|week|день|сутки|отдых|час|недел)/i.exec(inside);
    if (times) return { max: Math.min(9, Number(times[1])), kind: "rest" };
    if (/recharge|перезаряд|отдых/i.test(inside)) return { max: 1, kind: "rest" };
  }
  return null;
}

export function usesOf(m: UseSource): Use[] {
  const out: Use[] = [];
  if (m.legendary_actions?.length) {
    const text = m.legendary_desc ?? "";
    // «can take 3 legendary actions» (2014), «Legendary Action Uses: 3» (2024), «3 легендарных действия»; не сказано — 3.
    const n = /(\d)\s+(?:legendary|легендарн)/i.exec(text) ?? /(?:uses|использ[а-яё]*)[^\d]{0,12}(\d)/i.exec(text);
    out.push({ key: "legendary", name: "Легендарные действия", max: Number(n?.[1]) || 3, kind: "legendary" });
  }
  for (const [section, mark] of SECTIONS)
    (m[section] ?? []).forEach((a, i) => {
      const l = limit(a.name);
      // Ключ — место в статблоке, а не имя: перевод имя меняет.
      if (l && l.max > 0) out.push({ key: `${mark}${i}`, name: a.name.replace(/\s*\([^)]*\)/g, "").trim() || a.name, ...l });
    });
  return out;
}
