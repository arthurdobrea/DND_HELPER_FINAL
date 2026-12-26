import type { NextRequest } from "next/server";
import { MAX_HANDOUT_BYTES, saveHandout, showHandout } from "@/lib/handouts";
import { notifyWorld } from "@/lib/live";
import { getCurrentWorld } from "@/lib/world";

/** Картинка для игроков: тело — JPEG. Заголовки: x-title, x-src (откуда, «map:12»), x-show: 1 — сразу показать. */
export async function PUT(request: NextRequest) {
  const world = await getCurrentWorld();
  if (!world) return Response.json({ error: "Сначала выберите мир" }, { status: 400 });
  const buf = Buffer.from(await request.arrayBuffer());
  if (buf.length > MAX_HANDOUT_BYTES) return Response.json({ error: "Картинка больше 3 МБ" }, { status: 400 });
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return Response.json({ error: "Это не картинка" }, { status: 400 });
  const head = (name: string, max: number) => decodeURIComponent(request.headers.get(name) ?? "").trim().slice(0, max);
  const id = saveHandout(world.id, head("x-title", 120), head("x-src", 60), buf);
  if (request.headers.get("x-show") === "1") {
    showHandout(world.id, id);
    notifyWorld();
  }
  return Response.json({ id }, { status: 201 });
}
