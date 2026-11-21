/**
 * Существо из сборщика / Кузницы → существо приложения игрока (CreatureJson). Общий разбор (monster-creature.ts) читает
 * английский статблок, а у наших существ текст русский — поэтому механику атак берём прямо из структуры черновика.
 */
import { attackNumbers, buildMonster, type ForgeDraft } from "@/lib/forge";
import { monsterToCreature, type CreatureJson } from "@/lib/monster-creature";

const RU_SENSES: [RegExp, string][] = [
  [/тёмное зрение\s+(\d+)/i, "DARKVISION"],
  [/темное зрение\s+(\d+)/i, "DARKVISION"],
  [/слепое зрение\s+(\d+)/i, "BLINDSIGHT"],
  [/чувство вибрации\s+(\d+)/i, "TREMORSENSE"],
  [/истинное зрение\s+(\d+)/i, "TRUESIGHT"],
];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function draftToCreature(d: ForgeDraft, id: string): CreatureJson {
  const m = buildMonster(d);
  const c = monsterToCreature(m);
  c.id = id;
  for (const [re, key] of RU_SENSES) {
    const v = re.exec(d.senses)?.[1];
    if (v && !c.senses[key]) c.senses[key] = Number(v);
  }
  // Атаки сборщика: бонус, кости с модификатором, тип урона и дальность — из структуры, а не из текста
  for (const a of d.abilities) {
    if (a.kind !== "attack") continue;
    const act = c.actions.find((x) => x.name === a.name || x.name.startsWith(`${a.name} (`));
    if (!act) continue;
    const n = attackNumbers(d, a);
    act.attackBonus = n.toHit;
    act.dice = n.dmgBonus ? `${a.dice}${n.dmgBonus > 0 ? "+" : ""}${n.dmgBonus}` : a.dice;
    act.damageType = cap(a.dmgType);
    act.reach = (a.reach || (a.ranged ? "60 фт." : "5 фт.")).replace(/\.$/, "");
  }
  // «Существо совершает 2 атаки»: если атака одна — мультиатака повторяет её
  const multi = c.actions.find((x) => /мультиатак/i.test(x.name));
  const attacks = d.abilities.filter((a) => a.kind === "attack" && a.section === "action");
  if (multi && attacks.length === 1 && d.multiattack > 1) multi.parts = [{ name: attacks[0].name, count: d.multiattack }];
  return c;
}
