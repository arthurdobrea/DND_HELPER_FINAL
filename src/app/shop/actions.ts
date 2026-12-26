"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import type { Item } from "@/lib/catalog";
import { normalizeSheet } from "@/lib/character";
import { pay } from "@/lib/coins";
import { getDb, schema } from "@/lib/db";
import { addGift, giftFromItem } from "@/lib/gifts";
import { notifyHero, notifyWorld } from "@/lib/live";
import { noteMasterEdit } from "@/lib/master-edits";
import { findOrder } from "@/lib/shop";
import { localize } from "@/lib/translate/view";
import { requireWorld } from "@/lib/world";

/** Открыть магазин для игроков (полка появится на телефонах) или закрыть. */
export async function setShopOpen(open: boolean) {
  const world = await requireWorld();
  const db = getDb();
  if (open) db.insert(schema.shopOpen).values({ worldId: world.id }).onConflictDoNothing().run();
  else db.delete(schema.shopOpen).where(eq(schema.shopOpen.worldId, world.id)).run();
  notifyWorld();
  revalidatePath("/shop");
}

/** Продать вещь по заявке: монеты списываются у героя, вещь уходит ему в приложение. priceGp — цена за штуку. Ошибка — текст. */
export async function sellOrder(orderId: number, priceGp: number): Promise<string | null> {
  const world = await requireWorld();
  const row = findOrder(Number(orderId), world.id);
  if (!row || row.order.declined) return "Этой заявки уже нет";
  const { order, item, hero } = row;
  const cp = Math.round(Number(priceGp) * 100);
  if (!Number.isFinite(cp) || cp < 0) return "Укажите цену";
  if (item.qty !== null && item.qty < order.qty) return `На полке осталось: ${item.qty}`;
  const sheet = normalizeSheet(JSON.parse(hero.data));
  const coins = pay(sheet.coins, cp * order.qty);
  if (!coins) return `У героя «${hero.name}» не хватает монет`;
  const thing = JSON.parse(item.data) as Item;
  if (!addGift(hero.id, giftFromItem(thing, order.qty, localize("item", thing, "ru").entry))) return "У героя уже много неполученных вещей: пусть подключится";
  const db = getDb();
  db.transaction((tx) => {
    tx.update(schema.characters).set({ data: JSON.stringify({ ...sheet, coins }), updatedAt: new Date() }).where(eq(schema.characters.id, hero.id)).run();
    if (item.qty !== null) tx.update(schema.shopItems).set({ qty: item.qty - order.qty }).where(eq(schema.shopItems.id, item.id)).run();
    tx.delete(schema.shopOrders).where(eq(schema.shopOrders.id, order.id)).run();
  });
  noteMasterEdit(hero.id, ["coins"]);
  notifyWorld(); // остаток на полке изменился для всех
  notifyHero(hero.id);
  revalidatePath("/shop");
  return null;
}

/** Отказать: игрок увидит отказ у этой вещи и сможет попросить снова. */
export async function declineOrder(orderId: number) {
  const world = await requireWorld();
  const row = findOrder(Number(orderId), world.id);
  if (!row) return;
  getDb().update(schema.shopOrders).set({ declined: true }).where(eq(schema.shopOrders.id, row.order.id)).run();
  notifyHero(row.hero.id);
  revalidatePath("/shop");
}
