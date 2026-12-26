"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { QUEST_STATUSES, type QuestStatus } from "@/lib/db/schema";
import { readHours } from "@/lib/world-time";
import { requireWorld } from "@/lib/world";

type Fields = Record<string, string>;
const short = (v: unknown) => String(v ?? "").trim().slice(0, 160);
const long = (v: unknown) => String(v ?? "").trim().slice(0, 4000);

const refresh = () => {
  revalidatePath("/story", "layout");
  revalidatePath("/table");
};

// ---------- Квесты ----------

const quest = (id: number, worldId: number) => and(eq(schema.quests.id, Number(id)), eq(schema.quests.worldId, worldId));

export async function saveQuest(id: number | null, f: Fields) {
  const world = await requireWorld();
  const v = { title: short(f.title), goal: long(f.goal), giver: short(f.giver), reward: long(f.reward) };
  if (!v.title) return;
  if (id === null) getDb().insert(schema.quests).values({ worldId: world.id, ...v, createdAt: new Date() }).run();
  else getDb().update(schema.quests).set(v).where(quest(id, world.id)).run();
  refresh();
}

export async function setQuestStatus(id: number, status: QuestStatus) {
  const world = await requireWorld();
  if (!QUEST_STATUSES.includes(status)) return;
  getDb().update(schema.quests).set({ status }).where(quest(id, world.id)).run();
  refresh();
}

export async function deleteQuest(id: number) {
  const world = await requireWorld();
  getDb().delete(schema.quests).where(quest(id, world.id)).run();
  refresh();
}

// ---------- Фракции ----------

const faction = (id: number, worldId: number) => and(eq(schema.factions.id, Number(id)), eq(schema.factions.worldId, worldId));

export async function saveFaction(id: number | null, f: Fields) {
  const world = await requireWorld();
  const v = { name: short(f.name), about: long(f.about), reason: long(f.reason) };
  if (!v.name) return;
  if (id === null) getDb().insert(schema.factions).values({ worldId: world.id, ...v }).run();
  else getDb().update(schema.factions).set(v).where(faction(id, world.id)).run();
  refresh();
}

export async function setAttitude(id: number, attitude: number) {
  const world = await requireWorld();
  const n = Math.max(-3, Math.min(3, Math.round(Number(attitude) || 0)));
  getDb().update(schema.factions).set({ attitude: n }).where(faction(id, world.id)).run();
  refresh();
}

export async function deleteFaction(id: number) {
  const world = await requireWorld();
  getDb().delete(schema.factions).where(faction(id, world.id)).run();
  refresh();
}

// ---------- Угрозы ----------

const threat = (id: number, worldId: number) => and(eq(schema.threats.id, Number(id)), eq(schema.threats.worldId, worldId));

/** Срок задают новой угрозе: через сколько дней и часов это случится. Потом его двигает moveThreat. */
export async function saveThreat(id: number | null, f: Fields) {
  const world = await requireWorld();
  const v = { title: short(f.title), outcome: long(f.outcome) };
  if (!v.title) return;
  if (id === null) {
    const hours = Math.round((Number(f.days) || 0) * 24 + (Number(f.hours) || 0));
    getDb().insert(schema.threats).values({ worldId: world.id, ...v, due: readHours(world.id) + Math.max(0, Math.min(24 * 3650, hours)) }).run();
  } else getDb().update(schema.threats).set(v).where(threat(id, world.id)).run();
  refresh();
}

/** Отодвинуть срок (hours > 0) или приблизить. */
export async function moveThreat(id: number, hours: number) {
  const world = await requireWorld();
  const db = getDb();
  const row = db.select().from(schema.threats).where(threat(id, world.id)).get();
  const by = Math.round(Number(hours));
  if (!row || !Number.isFinite(by)) return;
  // Срок уже вышел — считаем новый от текущего часа, иначе «+1 день» оставил бы его в прошлом.
  const from = by > 0 ? Math.max(row.due, readHours(world.id)) : row.due;
  db.update(schema.threats).set({ due: Math.max(0, from + by) }).where(eq(schema.threats.id, row.id)).run();
  refresh();
}

export async function closeThreat(id: number, closed: boolean) {
  const world = await requireWorld();
  getDb().update(schema.threats).set({ closed: !!closed }).where(threat(id, world.id)).run();
  refresh();
}

export async function deleteThreat(id: number) {
  const world = await requireWorld();
  getDb().delete(schema.threats).where(threat(id, world.id)).run();
  refresh();
}
