import fs from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { handoutPath } from "@/lib/handouts";
import { getCurrentWorld } from "@/lib/world";

/** Картинка для страницы мастера: любая, и подготовленная тоже. */
export async function GET(_request: Request, ctx: RouteContext<"/api/show/[id]">) {
  const { id } = await ctx.params;
  const world = await getCurrentWorld();
  const row = world && getDb().select().from(schema.handouts).where(and(eq(schema.handouts.id, Number(id)), eq(schema.handouts.worldId, world.id))).get();
  const data = row && (await fs.readFile(handoutPath(row.file)).catch(() => null));
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-cache" } });
}
