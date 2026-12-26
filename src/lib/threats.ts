import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { hoursText, readHours } from "@/lib/world-time";

/** Срок словами: «через 3 дн.», «случилось», «случилось 5 ч назад». */
export const dueText = (left: number) => (left > 0 ? `через ${hoursText(left)}` : left === 0 ? "случилось" : `случилось ${hoursText(-left)} назад`);

/** Незакрытые угрозы мира, ближайшие сверху; left — сколько часов осталось. */
export function openThreats(worldId: number) {
  const now = readHours(worldId);
  return getDb()
    .select()
    .from(schema.threats)
    .where(and(eq(schema.threats.worldId, worldId), eq(schema.threats.closed, false)))
    .orderBy(asc(schema.threats.due))
    .all()
    .map((t) => ({ ...t, left: t.due - now }));
}
