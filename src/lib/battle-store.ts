import { eq } from "drizzle-orm";
import { d20, emptyBattle, mod, numberedName, ordered, sanitizeBattle, uid, type Battle } from "@/lib/battle";
import { getDb, schema } from "@/lib/db";

/** Текущий бой мира; битое состояние — пустой бой. */
export function readBattle(worldId: number): Battle {
  const row = getDb().select().from(schema.battles).where(eq(schema.battles.worldId, worldId)).get();
  try {
    return row ? sanitizeBattle(JSON.parse(row.state)) : emptyBattle();
  } catch {
    return emptyBattle();
  }
}

/** Коротко о бое для верхней панели и «Стола мастера»; null — боя нет. */
export type BattleBrief = { started: boolean; round: number; active: string | null; count: number };
export function battleBrief(b: Battle): BattleBrief | null {
  if (b.combatants.length === 0) return null;
  return { started: b.started, round: b.round, active: ordered(b.combatants).find((c) => c.id === b.activeId)?.name ?? null, count: b.combatants.length };
}

export const MAX_COMBATANTS = 60;
type MonsterStats = { key: string; name: string; dex: number; ac: number; hp: number; cr: number; type: string };

/** Добавляет существ к бою; в идущем бою они сразу получают инициативу. false — не помещаются. */
export function pushMonsters(b: Battle, m: MonsterStats, count: number): boolean {
  const n = Math.min(20, Math.max(1, Math.floor(Number(count) || 1)));
  if (b.combatants.length + n > MAX_COMBATANTS) return false;
  for (let i = 0; i < n; i++)
    b.combatants.push({
      id: uid(),
      kind: "monster",
      name: numberedName(m.name, b.combatants, n > 1),
      refKey: m.key,
      sheetId: 0,
      init: b.started ? d20() + mod(m.dex) : null,
      dex: mod(m.dex),
      ac: m.ac,
      hp: m.hp,
      hpMax: Math.max(1, m.hp),
      conditions: [],
      note: "",
      cr: m.cr,
      type: m.type,
      loot: null,
    });
  return true;
}
