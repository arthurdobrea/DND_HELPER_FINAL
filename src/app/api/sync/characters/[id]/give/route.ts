import { addGift } from "@/lib/gifts";
import { notifyHero } from "@/lib/live";
import { busyFor } from "@/lib/presence";
import { SYNC_CLIENT_HEADER, badRequest, findPc, json, notFound } from "@/lib/sync";

const MAX_ITEM_BYTES = 200 * 1024;

/**
 * Игрок передаёт вещь другу: {to: id героя того же мира, item: Item приложения игрока целиком}.
 * Вещь ложится в очередь подарков друга с именем отправителя; его приложение заберёт её обычным опросом.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/sync/characters/[id]/give">) {
  const { id } = await ctx.params;
  const from = findPc(Number(id));
  if (!from) return notFound();
  if (busyFor(from.id, request.headers.get(SYNC_CLIENT_HEADER))) return json({ error: "busy" }, 409);
  const body = (await request.json().catch(() => null)) as { to?: unknown; item?: unknown } | null;
  const to = typeof body?.to === "number" ? findPc(body.to) : undefined;
  if (!to || to.worldId !== from.worldId || to.id === from.id) return badRequest("bad to");
  const item = body?.item as { name?: unknown; quantity?: unknown } | null;
  if (!item || typeof item !== "object" || typeof item.name !== "string" || !item.name.trim()) return badRequest("bad item");
  if (JSON.stringify(item).length > MAX_ITEM_BYTES) return badRequest("item too big");
  const qty = typeof item.quantity === "number" && item.quantity > 0 ? item.quantity : 1;
  const gift = addGift(to.id, {
    name: item.name, qty, desc: "", weight: 0, costCp: 0, category: "gear", attunement: false,
    damage: "", damageType: "", properties: [], from: from.name, item,
  });
  if (!gift) return json({ error: "queue full" }, 409);
  notifyHero(to.id);
  return json({ ok: true });
}
