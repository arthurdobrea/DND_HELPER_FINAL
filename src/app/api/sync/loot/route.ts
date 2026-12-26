import type { NextRequest } from "next/server";
import { poolCp, poolItems } from "@/lib/loot-pool";
import { badRequest, json } from "@/lib/sync";

/** Добыча на делёже: GET /api/sync/loot?world=<id>. wants — кто из героев уже просит вещь. */
export async function GET(request: NextRequest) {
  const worldId = Number(request.nextUrl.searchParams.get("world"));
  if (!Number.isInteger(worldId) || worldId <= 0) return badRequest("world required");
  return json({ coinsCp: poolCp(worldId), items: poolItems(worldId) });
}
