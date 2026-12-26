import fs from "node:fs/promises";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { handoutPath } from "@/lib/handouts";
import { json, notFound } from "@/lib/sync";

/** Картинка для телефона: {id, title, image: base64 JPEG}. Только та, что показана сейчас: подготовленные игрокам не отдаём. */
export async function GET(_request: Request, ctx: RouteContext<"/api/sync/show/[id]">) {
  const { id } = await ctx.params;
  const row = getDb().select().from(schema.handouts).where(eq(schema.handouts.id, Number(id))).get();
  const data = row?.shownAt ? await fs.readFile(handoutPath(row.file)).catch(() => null) : null;
  if (!row || !data) return notFound();
  return json({ id: row.id, title: row.title, image: data.toString("base64") });
}
