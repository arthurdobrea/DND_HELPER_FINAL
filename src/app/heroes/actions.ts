"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { notifyHero, notifyWorld } from "@/lib/live";
import { requireWorld } from "@/lib/world";
import { applyLongRest, normalizeSheet } from "@/lib/character";
import { isAppHero } from "@/lib/heroes";
import { addHours, addRest, type RestKind } from "@/lib/world-time";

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

/** Отдых партии. Героев из приложения восстанавливает их телефон (он знает все ресурсы), заведённых вручную — мы сами. */
export async function partyRest(kind: RestKind) {
  const world = await requireWorld();
  if (kind !== "long" && kind !== "short") return;
  addRest(world.id, kind);
  const db = getDb();
  if (kind === "long") {
    const pcs = db.select().from(schema.characters).where(and(eq(schema.characters.worldId, world.id), eq(schema.characters.kind, "pc"))).all();
    for (const pc of pcs) {
      const sheet = normalizeSheet(JSON.parse(pc.data));
      if (isAppHero(pc.id, sheet)) continue;
      db.update(schema.characters).set({ data: JSON.stringify(applyLongRest(sheet)), updatedAt: new Date() }).where(eq(schema.characters.id, pc.id)).run();
    }
  }
  notifyWorld();
  revalidatePath("/heroes");
  revalidatePath("/characters");
  revalidatePath("/table");
}
