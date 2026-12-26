import type { Metadata } from "next";
import { connection } from "next/server";
import { desc, eq } from "drizzle-orm";
import { Ico } from "@/components/Ico";
import { PageHead } from "@/components/PageHead";
import { StoryTabs } from "@/components/story/StoryTabs";
import { ActButton, FormButton, type Field } from "@/components/story/WorldForms";
import { getDb, schema } from "@/lib/db";
import type { QuestStatus } from "@/lib/db/schema";
import { pageMeta } from "@/lib/meta";
import { requireWorld } from "@/lib/world";
import { deleteQuest, saveQuest, setQuestStatus } from "../world-actions";

export const metadata: Metadata = pageMeta("Сюжет · Квесты", "📜");

const GROUPS: { status: QuestStatus; title: string; set: string }[] = [
  { status: "active", title: "В работе", set: "Взяли" },
  { status: "offered", title: "Предложены", set: "Предложен" },
  { status: "done", title: "Выполнены", set: "Выполнен" },
  { status: "failed", title: "Провалены", set: "Провален" },
];

/** Обычный следующий шаг: его кнопка заметнее. */
const NEXT: Partial<Record<QuestStatus, QuestStatus>> = { offered: "active", active: "done" };

const fields = (q?: typeof schema.quests.$inferSelect): Field[] => [
  { name: "title", label: "Название", value: q?.title },
  { name: "goal", label: "Цель", kind: "text", hint: "Что нужно сделать", value: q?.goal },
  { name: "giver", label: "Кто дал", value: q?.giver },
  { name: "reward", label: "Награда", kind: "text", hint: "Золото, вещи, услуга, доброе имя", value: q?.reward },
];

export default async function QuestsPage() {
  await connection();
  const world = await requireWorld();
  const quests = getDb().select().from(schema.quests).where(eq(schema.quests.worldId, world.id)).orderBy(desc(schema.quests.id)).all();
  return (
    <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
      <PageHead title="Сюжет" sub="Что партии поручили, кто и что за это обещал.">
        <StoryTabs active="quests" />
      </PageHead>
      <FormButton primary icon="plus" label="Новый квест" fields={fields()} save={saveQuest.bind(null, null)} />
      {quests.length === 0 && <p className="card mt-4 p-6 text-muted">Квестов пока нет.</p>}
      {GROUPS.map((g) => {
        const list = quests.filter((q) => q.status === g.status);
        return list.length === 0 ? null : (
          <section key={g.status} className="mt-6">
            <h2 className="mb-2 font-display text-2xl">{g.title}</h2>
            <ul className="grid items-start gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,22rem),1fr))]">
              {list.map((q) => (
                <li key={q.id} className={`card p-4 ${q.status === "done" || q.status === "failed" ? "opacity-75" : ""}`}>
                  <h3 className="font-display text-xl leading-tight break-words">{q.title}</h3>
                  {q.goal && <p className="mt-1.5 break-words whitespace-pre-wrap">{q.goal}</p>}
                  <dl className="mt-2 space-y-1 text-sm">
                    {([["Кто дал", q.giver], ["Награда", q.reward]] as const).map(([l, v]) => v && (
                      <div key={l}><dt className="inline text-muted">{l}: </dt><dd className="inline break-words whitespace-pre-wrap">{v}</dd></div>
                    ))}
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {GROUPS.filter((x) => x.status !== q.status).map((x) => (
                      <ActButton key={x.status} className={`btn ${NEXT[q.status] === x.status ? "btn-primary" : "btn-ghost"}`} act={setQuestStatus.bind(null, q.id, x.status)}>{x.set}</ActButton>
                    ))}
                    <ActButton className="btn btn-ghost btn-danger" title="Удалить" ask={`Удалить квест «${q.title}»?`} act={deleteQuest.bind(null, q.id)}><Ico n="trash" /></ActButton>
                    <FormButton key={JSON.stringify(q)} label="Изменить" fields={fields(q)} save={saveQuest.bind(null, q.id)} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
