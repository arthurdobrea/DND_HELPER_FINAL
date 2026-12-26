import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { getDb, schema } from "@/lib/db";
import { readBattle } from "@/lib/battle-store";
import { worldMarks } from "@/lib/marks";
import { badRequest, battleView, json } from "@/lib/sync";

/** Текущий бой мира: GET /api/sync/battle?world=<id>. Нет боя — пустой, started: false. */
export async function GET(request: NextRequest) {
  const worldId = Number(request.nextUrl.searchParams.get("world"));
  if (!Number.isInteger(worldId) || worldId <= 0) return badRequest("world required");
  const row = getDb().select({ updatedAt: schema.battles.updatedAt }).from(schema.battles).where(eq(schema.battles.worldId, worldId)).get();
  return json(battleView(readBattle(worldId), row?.updatedAt ?? null, worldMarks(worldId)));
}
