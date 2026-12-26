import { notifyWant, notifyWorld } from "@/lib/live";
import { setWant } from "@/lib/loot-pool";
import { busyFor } from "@/lib/presence";
import { SYNC_CLIENT_HEADER, badRequest, findPc, json, notFound } from "@/lib/sync";

/** Игрок просит вещь из добычи: {item, want}. Отдаёт её мастер. 409 — вещь уже кому-то ушла. */
export async function POST(request: Request, ctx: RouteContext<"/api/sync/characters/[id]/want">) {
  const { id } = await ctx.params;
  const row = findPc(Number(id));
  if (!row) return notFound();
  if (busyFor(row.id, request.headers.get(SYNC_CLIENT_HEADER))) return json({ error: "busy" }, 409);
  const body = (await request.json().catch(() => null)) as { item?: unknown; want?: unknown } | null;
  if (!Number.isInteger(body?.item) || typeof body?.want !== "boolean") return badRequest("item and want required");
  if (!setWant(row, body.item as number, body.want)) return json({ error: "gone" }, 409);
  notifyWorld(); // другим игрокам: видно, кто ещё просит
  notifyWant();
  return json({ ok: true });
}
