import { MONSTER_TYPES, label } from "@/lib/catalog/labels";
import { crText } from "@/lib/cr";
import { listForgeMonsters } from "@/lib/custom-monsters";
import { getCurrentWorld } from "@/lib/world";

/** Существа Кузницы текущего мира для панели «Добавить в бой»: GET /api/monsters/forge (новые сверху). */
export async function GET() {
  const world = await getCurrentWorld();
  if (!world) return Response.json({ items: [] });
  return Response.json({
    items: listForgeMonsters(world.id).map(({ key, starred, monster: m }) => ({
      key,
      name: m.name,
      type: m.type,
      typeLabel: label(MONSTER_TYPES, m.type),
      cr: m.cr,
      crLabel: crText(m.cr),
      hp: m.hit_points,
      ac: m.armor_class,
      dex: m.dexterity,
      source: "Кузница",
      starred,
    })),
  });
}
