import type { Metadata } from "next";
import { connection } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { Ico } from "@/components/Ico";
import { PageHead } from "@/components/PageHead";
import { StoryTabs } from "@/components/story/StoryTabs";
import { ActButton, FormButton, type Field } from "@/components/story/WorldForms";
import { ATTITUDE, attitudeOf } from "@/lib/attitude";
import { getDb, schema } from "@/lib/db";
import { pageMeta } from "@/lib/meta";
import { requireWorld } from "@/lib/world";
import { deleteFaction, saveFaction, setAttitude } from "../world-actions";

export const metadata: Metadata = pageMeta("Сюжет · Фракции", "📜");

const fields = (f?: typeof schema.factions.$inferSelect): Field[] => [
  { name: "name", label: "Название", value: f?.name },
  { name: "about", label: "Кто они и чего хотят", kind: "text", value: f?.about },
  { name: "reason", label: "Почему так относятся к партии", kind: "text", value: f?.reason },
];

export default async function FactionsPage() {
  await connection();
  const world = await requireWorld();
  const list = getDb().select().from(schema.factions).where(eq(schema.factions.worldId, world.id)).orderBy(desc(schema.factions.attitude), asc(schema.factions.name)).all();
  return (
    <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
      <PageHead title="Сюжет" sub="Гильдии, культы и дома: чего они хотят и как относятся к партии. Друзья сверху.">
        <StoryTabs active="factions" />
      </PageHead>
      <FormButton primary icon="plus" label="Новая фракция" fields={fields()} save={saveFaction.bind(null, null)} />
      {list.length === 0 && <p className="card mt-4 p-6 text-muted">Фракций пока нет.</p>}
      <ul className="mt-5 grid items-start gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,24rem),1fr))]">
        {list.map((f) => {
          const a = attitudeOf(f.attitude);
          return (
            <li key={f.id} className="card p-4">
              <h2 className="font-display text-xl leading-tight break-words">{f.name}</h2>
              <div className="mt-2 flex items-center gap-2">
                <ActButton className="btn h-11 w-11 !p-0 text-xl" title="Отношение хуже" disabled={f.attitude <= -3} act={setAttitude.bind(null, f.id, f.attitude - 1)}>−</ActButton>
                <span className="min-w-0 flex-1">
                  <b className="block text-center" style={{ color: a.color }}>{a.label}</b>
                  <span className="mt-1 flex gap-1" aria-hidden="true">
                    {ATTITUDE.map((x) => <i key={x.value} className="h-2 flex-1 rounded-full" style={{ background: x.value === f.attitude ? a.color : "rgb(255 255 255 / 0.12)" }} />)}
                  </span>
                </span>
                <ActButton className="btn h-11 w-11 !p-0 text-xl" title="Отношение лучше" disabled={f.attitude >= 3} act={setAttitude.bind(null, f.id, f.attitude + 1)}>+</ActButton>
              </div>
              {f.about && <p className="mt-3 break-words whitespace-pre-wrap">{f.about}</p>}
              {f.reason && <p className="mt-2 text-sm break-words whitespace-pre-wrap"><span className="text-muted">Почему так: </span>{f.reason}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <ActButton className="btn btn-ghost btn-danger" title="Удалить" ask={`Удалить фракцию «${f.name}»?`} act={deleteFaction.bind(null, f.id)}><Ico n="trash" /></ActButton>
                <FormButton key={`${f.name}|${f.about}|${f.reason}`} label="Изменить" fields={fields(f)} save={saveFaction.bind(null, f.id)} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
