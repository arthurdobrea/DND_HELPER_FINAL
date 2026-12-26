import { notifyMarks } from "@/lib/live";
import { cleanMarks, saveMarks } from "@/lib/marks";
import { busyFor } from "@/lib/presence";
import { SYNC_CLIENT_HEADER, badRequest, findPc, json, notFound } from "@/lib/sync";

/** Что герой навесил на врагов: {marks: [{target, name, title, held}]}, список целиком вместо прежнего. */
export async function POST(request: Request, ctx: RouteContext<"/api/sync/characters/[id]/marks">) {
  const { id } = await ctx.params;
  const row = findPc(Number(id));
  if (!row) return notFound();
  if (busyFor(row.id, request.headers.get(SYNC_CLIENT_HEADER))) return json({ error: "busy" }, 409);
  const body = (await request.json().catch(() => null)) as { marks?: unknown } | null;
  const marks = cleanMarks(body?.marks);
  if (!marks) return badRequest("marks required");
  saveMarks(row.id, marks);
  notifyMarks();
  return json({ ok: true });
}
