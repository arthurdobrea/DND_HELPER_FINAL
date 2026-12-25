import { battleBrief, readBattle } from "@/lib/battle-store";
import { getCurrentWorld } from "@/lib/world";

/** Коротко о бое — для верхней панели: GET /api/battle. */
export async function GET() {
  const world = await getCurrentWorld();
  return Response.json({ brief: world ? battleBrief(readBattle(world.id)) : null }, { headers: { "cache-control": "no-store" } });
}
