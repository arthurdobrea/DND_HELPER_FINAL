/** Магазин глазами игрока: что на полке и заявки «хочу купить». Продаёт всегда мастер (sellOrder в app/shop/actions.ts). */
import { and, asc, eq } from "drizzle-orm";
import type { Item } from "@/lib/catalog";
import { getDb, schema } from "@/lib/db";
import { localizeMany } from "@/lib/translate/view";

export const isShopOpen = (worldId: number) => !!getDb().select().from(schema.shopOpen).where(eq(schema.shopOpen.worldId, worldId)).get();

/** Цена в медных монетах; null — цену скажет мастер. */
const cpOf = (gp: number | null) => (gp === null ? null : Math.round(gp * 100));

/** Полка для телефона: только то, что есть в наличии. Магазин закрыт — пусто. */
export function shopView(worldId: number) {
  if (!isShopOpen(worldId)) return { open: false, items: [] };
  const rows = getDb().select().from(schema.shopItems).where(eq(schema.shopItems.worldId, worldId)).orderBy(asc(schema.shopItems.name)).all().filter((r) => r.qty !== 0);
  const items = localizeMany("item", rows.map((r) => JSON.parse(r.data) as Item), "ru").entries;
  return {
    open: true,
    items: rows.map((r, i) => ({
      id: r.id,
      name: items[i].name,
      priceCp: cpOf(r.price),
      /** Остаток; null — без ограничений. */
      qty: r.qty,
      category: items[i].category,
      rarity: items[i].rarity,
      attunement: items[i].attunement,
      desc: items[i].desc,
    })),
  };
}

const orderRows = () =>
  getDb()
    .select({ order: schema.shopOrders, item: schema.shopItems, hero: schema.characters })
    .from(schema.shopOrders)
    .innerJoin(schema.shopItems, eq(schema.shopItems.id, schema.shopOrders.shopItemId))
    .innerJoin(schema.characters, eq(schema.characters.id, schema.shopOrders.characterId));

/** Заявки героя — для его телефона. */
export const heroOrders = (heroId: number) =>
  orderRows().where(eq(schema.shopOrders.characterId, heroId)).all().map(({ order }) => ({ item: order.shopItemId, qty: order.qty, declined: order.declined }));

/** Заявки мира, на которые мастер ещё не ответил, старые сверху. */
export const worldOrders = (worldId: number) =>
  orderRows().where(and(eq(schema.shopItems.worldId, worldId), eq(schema.shopOrders.declined, false))).orderBy(asc(schema.shopOrders.id)).all();

export const findOrder = (id: number, worldId: number) =>
  orderRows().where(and(eq(schema.shopOrders.id, id), eq(schema.shopItems.worldId, worldId))).get();

/**
 * Игрок просит купить qty штук (0 — передумал). Одна заявка на вещь: повтор меняет количество, поэтому потерянный ответ и
 * второе нажатие не удваивают покупку. Ошибка — текст, null — принято.
 */
export function placeOrder(hero: { id: number; worldId: number }, itemId: number, qty: number): string | null {
  const db = getDb();
  const own = and(eq(schema.shopOrders.characterId, hero.id), eq(schema.shopOrders.shopItemId, itemId));
  if (qty === 0) {
    db.delete(schema.shopOrders).where(own).run();
    return null;
  }
  const item = db.select().from(schema.shopItems).where(and(eq(schema.shopItems.id, itemId), eq(schema.shopItems.worldId, hero.worldId))).get();
  if (!item || !isShopOpen(hero.worldId)) return "no such item";
  if (qty > (item.qty ?? 99)) return "not enough in stock";
  const now = new Date();
  db.insert(schema.shopOrders)
    .values({ characterId: hero.id, shopItemId: itemId, qty, createdAt: now })
    .onConflictDoUpdate({ target: [schema.shopOrders.characterId, schema.shopOrders.shopItemId], set: { qty, declined: false, createdAt: now } })
    .run();
  return null;
}
