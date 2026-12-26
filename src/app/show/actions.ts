"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { discardFile } from "@/lib/backup";
import { getDb, schema } from "@/lib/db";
import { handoutPath, portraits, showHandout } from "@/lib/handouts";
import { notifyWorld } from "@/lib/live";
import { requireWorld } from "@/lib/world";

/** Показать картинку на телефонах игроков; null — убрать. */
export async function showPicture(id: number | null) {
  const world = await requireWorld();
  showHandout(world.id, id === null ? null : Number(id));
  notifyWorld();
  revalidatePath("/show");
  revalidatePath("/npcs", "layout");
}

/** Показать портрет NPC. Имя игрокам — только если мастер решил его назвать. */
export async function showPortrait(npcId: number, withName: boolean) {
  const world = await requireWorld();
  const db = getDb();
  const npc = db.select({ name: schema.characters.name }).from(schema.characters).where(and(eq(schema.characters.id, Number(npcId)), eq(schema.characters.worldId, world.id))).get();
  const pic = portraits(world.id).get(Number(npcId));
  if (!npc || !pic) return;
  db.update(schema.handouts).set({ title: withName ? npc.name : "" }).where(eq(schema.handouts.id, pic)).run();
  showHandout(world.id, pic);
  notifyWorld();
  revalidatePath("/show");
  revalidatePath(`/npcs/${npcId}`);
}

export async function deletePicture(id: number) {
  const world = await requireWorld();
  const row = getDb().delete(schema.handouts).where(and(eq(schema.handouts.id, Number(id)), eq(schema.handouts.worldId, world.id))).returning().get();
  if (!row) return;
  discardFile(handoutPath(row.file));
  if (row.shownAt) notifyWorld();
  revalidatePath("/show");
  revalidatePath("/npcs", "layout");
}
