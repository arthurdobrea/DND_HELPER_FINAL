import { HpBar, PageHead } from "@/components/PageHead";
import { Crest } from "@/components/Crest";
import { Ico } from "@/components/Ico";
import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireWorld } from "@/lib/world";
import { normalizeSheet } from "@/lib/character";
import { portraits } from "@/lib/handouts";
import { pageMeta } from "@/lib/meta";

export const metadata: Metadata = pageMeta("NPC", "🎭");

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

export default async function NpcsPage() {
  await connection();
  const world = await requireWorld();
  const faces = portraits(world.id);
  const rows = getDb()
    .select()
    .from(schema.characters)
    .where(and(eq(schema.characters.worldId, world.id), eq(schema.characters.kind, "npc")))
    .orderBy(asc(schema.characters.name))
    .all()
    .map((r) => ({ id: r.id, s: normalizeSheet(JSON.parse(r.data)) }));

  return (
    <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
      <PageHead title="NPC" sub="Каждый с листом, мотивацией и заметками. В бой их добавляют в трекере.">
        <Link href="/npcs/builder" className="btn btn-primary" title="Собрать существо из блоков: перетаскивайте способности и заклинания, заменяйте и правьте"><Ico n="block" /> Собрать из блоков</Link>
        <Link href="/npcs/new" className="btn" title="Быстро: один монстр бестиария + имя и предыстория"><Ico n="claw" /> Из бестиария</Link>
      </PageHead>

      {rows.length === 0 && (
        <div className="card mt-4 p-6 text-center text-muted">
          <p className="font-display text-xl">Пока нет NPC</p>
          <p className="mt-2 text-sm">Задайте имя, предысторию и мотивацию, выберите существо из бестиария — лист соберётся сам.</p>
        </div>
      )}

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr))]">
        {rows.map(({ id, s }) => (
          <Link key={id} href={`/npcs/${id}`} className="card flex flex-col gap-3 p-4 hover:bg-panel-2">
            <div className="flex items-center gap-3.5">
              {faces.has(id) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/show/${faces.get(id)}`} alt="" loading="lazy" className="h-[60px] w-[60px] shrink-0 rounded-2xl object-cover object-top" />
              ) : (
                <Crest id={id} kind="npc" role={`${s.race} ${s.className}`} size={52} />
              )}
              <div className="min-w-0 leading-tight">
                <h2 className="truncate font-display text-2xl">{s.name || "Без имени"}</h2>
                <p className="truncate text-muted">{[s.className, s.race].filter(Boolean).join(" · ") || "—"}</p>
              </div>
            </div>
            {s.motivation && <p className="text-lg leading-snug">{clip(s.motivation, 130)}</p>}
            <div className="mt-auto">
              <div className="flex text-sm">
                <span>КД <b>{s.ac}</b></span>
                <b className="ml-auto">{s.hpCurrent} / {s.hpMax}</b>
              </div>
              <HpBar hp={s.hpCurrent} max={s.hpMax} className="mt-1.5" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
