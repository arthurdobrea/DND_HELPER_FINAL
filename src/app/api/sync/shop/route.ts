import type { NextRequest } from "next/server";
import { shopView } from "@/lib/shop";
import { badRequest, json } from "@/lib/sync";

/** Полка магазина для игроков: GET /api/sync/shop?world=<id>. Закрыт — {open: false, items: []}. */
export async function GET(request: NextRequest) {
  const worldId = Number(request.nextUrl.searchParams.get("world"));
  if (!Number.isInteger(worldId) || worldId <= 0) return badRequest("world required");
  return json(shopView(worldId));
}
