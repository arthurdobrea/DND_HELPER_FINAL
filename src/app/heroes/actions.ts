"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { notifyHero } from "@/lib/live";
import { requireWorld } from "@/lib/world";
import { addHours } from "@/lib/world-time";

/** «Прошло N дней и M часов» в текущем мире: часы мира растут, героям — звонок, чтобы приложение сразу забрало время. */
export async function passWorldTime(form: FormData) {
  const world = await requireWorld();
  const n = (Number(form.get("days")) || 0) * 24 + (Number(form.get("hours")) || 0);
  if (!Number.isInteger(n) || n <= 0 || n > 24 * 3650) return;
  addHours(world.id, n);
  const pcs = getDb()
    .select({ id: schema.characters.id })
    .from(schema.characters)
    .where(and(eq(schema.characters.worldId, world.id), eq(schema.characters.kind, "pc")))
    .all();
  for (const pc of pcs) notifyHero(pc.id);
  revalidatePath("/heroes");
  revalidatePath("/table");
}
