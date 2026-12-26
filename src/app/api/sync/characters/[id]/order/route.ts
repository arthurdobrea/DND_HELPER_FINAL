import { notifyHero, notifyOrder } from "@/lib/live";
import { busyFor } from "@/lib/presence";
import { placeOrder } from "@/lib/shop";
import { SYNC_CLIENT_HEADER, badRequest, findPc, json, notFound } from "@/lib/sync";

/** Игрок просит купить вещь из магазина: {item: id на полке, qty}; qty 0 — передумал. Монеты и вещь двигает только мастер. */
export async function POST(request: Request, ctx: RouteContext<"/api/sync/characters/[id]/order">) {
  const { id } = await ctx.params;
  const row = findPc(Number(id));
  if (!row) return notFound();
  if (busyFor(row.id, request.headers.get(SYNC_CLIENT_HEADER))) return json({ error: "busy" }, 409);
  const body = (await request.json().catch(() => null)) as { item?: unknown; qty?: unknown } | null;
  const qty = body?.qty;
  if (!Number.isInteger(body?.item) || typeof qty !== "number" || !Number.isInteger(qty) || qty < 0 || qty > 99) return badRequest("item and qty required");
  const error = placeOrder(row, body!.item as number, qty);
  if (error) return json({ error }, 409);
  notifyHero(row.id);
  notifyOrder(qty ? row.name : null);
  return json({ ok: true });
}
