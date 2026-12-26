"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getItems, type Item } from "@/lib/catalog";
import { coinsToGp, type Loot } from "@/lib/battle";
import { normalizeSheet } from "@/lib/character";
import { addPurse, splitCp } from "@/lib/coins";
import { getDb, schema } from "@/lib/db";
import { addGift, customGift, giftFromItem, type Gift } from "@/lib/gifts";
import { notifyHero, notifyWorld } from "@/lib/live";
import { poolCp } from "@/lib/loot-pool";
import { noteMasterEdit } from "@/lib/master-edits";
import { localize } from "@/lib/translate/view";
import { requireWorld } from "@/lib/world";

const done = () => {
  notifyWorld();
  revalidatePath("/battle");
  revalidatePath("/heroes");
};

/** «Клык (≈12 зм)» → вещь «Клык» с ценой 12 зм. */
function trophyGift(text: string) {
  const [, name, price] = /^(.*?)(?:\s*\(≈([\d.]+) зм\))?$/.exec(text.trim())!;
  return customGift(name || "Трофей", 1, "", 0, Number(price) || 0);
}

/** Выложить добычу игрокам на делёж. Монеты копятся отдельно. Ошибка — текст. */
export async function shareLoot(loot: Loot): Promise<string | null> {
  const world = await requireWorld();
  const catalog = new Map((await getItems().catch(() => [] as Item[])).map((i) => [i.key, i]));
  const gifts = [
    ...loot.items.slice(0, 200).map((l) => {
      const i = catalog.get(String(l.key));
      return i ? giftFromItem(i, 1, localize("item", i, "ru").entry) : customGift(String(l.name).slice(0, 120), 1, "", 0, Number(l.price) || 0);
    }),
    ...loot.trophies.slice(0, 200).map((t) => trophyGift(String(t).slice(0, 120))),
  ];
  const cp = Math.round(coinsToGp(loot.coins) * 100);
  if (!Number.isFinite(cp) || cp < 0) return "Не понял, сколько монет";
  getDb().transaction((tx) => {
    for (const g of gifts) tx.insert(schema.lootItems).values({ worldId: world.id, gift: JSON.stringify(g) }).run();
    if (cp) tx.insert(schema.lootCoins).values({ worldId: world.id, cp }).onConflictDoUpdate({ target: schema.lootCoins.worldId, set: { cp: poolCp(world.id) + cp } }).run();
  });
  done();
  return null;
}

const itemWhere = (id: number, worldId: number) => and(eq(schema.lootItems.id, id), eq(schema.lootItems.worldId, worldId));

/** Отдать вещь герою; heroId null — никому, просто убрать. Ошибка — текст. */
export async function giveLoot(itemId: number, heroId: number | null): Promise<string | null> {
  const world = await requireWorld();
  const db = getDb();
  const row = db.select().from(schema.lootItems).where(itemWhere(Number(itemId), world.id)).get();
  if (!row) return "Эту вещь уже отдали";
  if (heroId !== null) {
    const hero = db.select().from(schema.characters).where(and(eq(schema.characters.id, Number(heroId)), eq(schema.characters.worldId, world.id), eq(schema.characters.kind, "pc"))).get();
    if (!hero) return "Герой не найден";
    if (!addGift(hero.id, JSON.parse(row.gift) as Omit<Gift, "id">)) return `У героя «${hero.name}» уже много неполученных вещей: пусть подключится`;
    notifyHero(hero.id);
  }
  db.delete(schema.lootItems).where(eq(schema.lootItems.id, row.id)).run();
  done();
  return null;
}

/** Разделить монеты поровну между выбранными героями. Ошибка — текст. */
export async function splitLootCoins(heroIds: number[]): Promise<string | null> {
  const world = await requireWorld();
  const db = getDb();
  const cp = poolCp(world.id);
  if (cp <= 0) return "Монет больше нет";
  const heroes = heroIds.length ? db.select().from(schema.characters).where(and(inArray(schema.characters.id, heroIds.map(Number)), eq(schema.characters.worldId, world.id), eq(schema.characters.kind, "pc"))).all() : [];
  if (heroes.length === 0) return "Выберите, между кем делить";
  const parts = splitCp(cp, heroes.length);
  db.transaction((tx) => {
    heroes.forEach((h, i) => {
      const sheet = normalizeSheet(JSON.parse(h.data));
      tx.update(schema.characters).set({ data: JSON.stringify({ ...sheet, coins: addPurse(sheet.coins, parts[i]) }), updatedAt: new Date() }).where(eq(schema.characters.id, h.id)).run();
    });
    tx.delete(schema.lootCoins).where(eq(schema.lootCoins.worldId, world.id)).run();
  });
  for (const h of heroes) {
    noteMasterEdit(h.id, ["coins"]);
    notifyHero(h.id);
  }
  done();
  return null;
}

/** На чём герой сейчас держит концентрацию (по файлу из приложения игрока); пусто — ни на чём. */
export async function heroConcentration(heroId: number): Promise<string> {
  await requireWorld();
  const { readHeroBag } = await import("@/lib/hero-bag");
  const { readTrackerFile } = await import("@/lib/sync");
  return readHeroBag(readTrackerFile(Number(heroId)), 2)?.concentration ?? "";
}
