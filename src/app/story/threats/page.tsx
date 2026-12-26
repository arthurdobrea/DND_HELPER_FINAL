import type { Metadata } from "next";
import { connection } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { Ico } from "@/components/Ico";
import { PageHead } from "@/components/PageHead";
import { StoryTabs } from "@/components/story/StoryTabs";
import { ActButton, FormButton } from "@/components/story/WorldForms";
import { getDb, schema } from "@/lib/db";
import { pageMeta } from "@/lib/meta";
import { dueText, openThreats } from "@/lib/threats";
import { requireWorld } from "@/lib/world";
import { hoursText, readHours } from "@/lib/world-time";
import { closeThreat, deleteThreat, moveThreat, saveThreat } from "../world-actions";

export const metadata: Metadata = pageMeta("Сюжет · Угрозы", "📜");

export default async function ThreatsPage() {
  await connection();
  const world = await requireWorld();
  const list = openThreats(world.id);
  const closed = getDb().select().from(schema.threats).where(and(eq(schema.threats.worldId, world.id), eq(schema.threats.closed, true))).orderBy(desc(schema.threats.id)).all();
  return (
    <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
      <PageHead title="Сюжет" sub={`Что случится, если партия не успеет. Срок идёт вместе со временем мира: с начала прошло ${hoursText(readHours(world.id))}.`}>
        <StoryTabs active="threats" />
      </PageHead>
      <FormButton
        primary
        icon="plus"
        label="Новая угроза"
        fields={[
          { name: "title", label: "Что происходит", hint: "Культ готовит ритуал" },
          { name: "outcome", label: "Что случится, когда выйдет срок", kind: "text" },
          { name: "days", label: "Через сколько дней", kind: "number", value: "3" },
          { name: "hours", label: "и часов", kind: "number", value: "0" },
        ]}
        save={saveThreat.bind(null, null)}
      />
      {list.length === 0 && <p className="card mt-4 p-6 text-muted">Сейчас партии ничто не угрожает.</p>}
      <ul className="mt-5 grid items-start gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,24rem),1fr))]">
        {list.map((t) => (
          <li key={t.id} className={`card p-4 ${t.left <= 0 ? "foe" : t.left <= 24 ? "!border-[#f3b562]" : ""}`}>
            <p className="flex items-center gap-2 font-bold" style={{ color: t.left <= 0 ? undefined : t.left <= 24 ? "#f3b562" : "#4fd1b0" }}><Ico n="clock" /> {dueText(t.left)}</p>
            <h2 className="mt-1 font-display text-xl leading-tight break-words">{t.title}</h2>
            {t.outcome && <p className="mt-1.5 break-words whitespace-pre-wrap">{t.outcome}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <ActButton className="btn btn-primary" act={closeThreat.bind(null, t.id, true)}>{t.left <= 0 ? "Сыграно" : "Предотвращена"}</ActButton>
              <ActButton className="btn btn-ghost" title="Ускорить на день" act={moveThreat.bind(null, t.id, -24)}>−1 день</ActButton>
              <ActButton className="btn btn-ghost" title="Отсрочить на день" act={moveThreat.bind(null, t.id, 24)}>+1 день</ActButton>
              <ActButton className="btn btn-ghost btn-danger" title="Удалить" ask={`Удалить угрозу «${t.title}»?`} act={deleteThreat.bind(null, t.id)}><Ico n="trash" /></ActButton>
              <FormButton key={`${t.title}|${t.outcome}`} label="Изменить" fields={[{ name: "title", label: "Что происходит", value: t.title }, { name: "outcome", label: "Что случится, когда выйдет срок", kind: "text", value: t.outcome }]} save={saveThreat.bind(null, t.id)} />
            </div>
          </li>
        ))}
      </ul>
      {closed.length > 0 && (
        <details className="card mt-6 p-4">
          <summary className="cursor-pointer text-muted">Позади: {closed.length}</summary>
          <ul>
            {closed.map((t) => (
              <li key={t.id} className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-2">
                <span className="min-w-0 flex-1 break-words">{t.title}</span>
                <ActButton className="btn btn-ghost" act={closeThreat.bind(null, t.id, false)}>Вернуть</ActButton>
                <ActButton className="btn btn-ghost btn-danger" title="Удалить" act={deleteThreat.bind(null, t.id)}><Ico n="trash" /></ActButton>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
