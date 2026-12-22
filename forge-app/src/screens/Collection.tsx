/** Коллекция: всё созданное, поиск, фильтры, избранное. */
import { useMemo, useState } from "react";
import { useApp } from "@/app";
import { KIND_ICON as STORY_ICON } from "@/lib/story-ai";
import { entitySubtitle } from "@/lib/ai-forge";
import { Chip, Empty, Sheet } from "@/ui/kit";
import { EntityView, KIND_ICON } from "@/ui/entity";
import { EntryActions } from "@/ui/entry-actions";
import { blankEntity } from "./Builder";

type Filter = "all" | "star" | "monster" | "item" | "spell" | "story";

export function CollectionScreen() {
  const { entries, stories, openBuilder, setTab, openStory } = useApp();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const open = entries.find((e) => e.id === openId) ?? null;

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return entries.filter((e) => (filter === "all" ? true : filter === "star" ? e.starred : e.kind === filter) && (!s || e.name.toLowerCase().includes(s) || e.prompt.toLowerCase().includes(s)));
  }, [entries, q, filter]);

  return (
    <div className="px-4 pt-3">
      <div className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Поиск по названию и запросу" className="input" />
        <button type="button" className="btn btn-primary shrink-0 px-4" onClick={() => setCreating(true)} aria-label="Создать вручную">
          ＋
        </button>
      </div>
      <div className="no-scrollbar -mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4">
        {(
          [
            ["all", `Все · ${entries.length}`],
            ["star", "★ Избранное"],
            ["monster", "🐲 Существа"],
            ["item", "🗡️ Предметы"],
            ["spell", "✨ Заклинания"],
            ["story", `📖 Истории · ${stories.length}`],
          ] as const
        ).map(([id, l]) => (
          <Chip key={id} on={filter === id} onClick={() => setFilter(id)}>
            {l}
          </Chip>
        ))}
      </div>

      {filter === "story" ? (
        stories.length === 0 ? (
          <Empty icon="📖" title="Историй пока нет" text="Напишите первую во вкладке «Истории»." action={<button type="button" className="btn btn-primary" onClick={() => setTab("stories")}>📖 К историям</button>} />
        ) : (
          <div className="mt-3 space-y-1.5 pb-4">
            {stories
              .filter((s) => !q.trim() || s.name.toLowerCase().includes(q.trim().toLowerCase()))
              .map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="flex w-full items-center gap-3 rounded-2xl border border-border bg-panel px-3 py-2.5 text-left active:bg-panel-2"
                  onClick={() => {
                    openStory(s.id);
                    setTab("stories");
                  }}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-panel-2 text-xl">{STORY_ICON[s.kind]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{s.name || "Без имени"}</span>
                    <span className="block truncate text-[12px] text-muted">{s.tagline || new Date(s.createdAt).toLocaleDateString("ru-RU")}</span>
                  </span>
                  {s.starred && <span className="text-accent">★</span>}
                </button>
              ))}
          </div>
        )
      ) : list.length === 0 ? (
        <Empty
          icon="📚"
          title={entries.length ? "Ничего не нашлось" : "Коллекция пуста"}
          text={entries.length ? "Попробуйте другой запрос или фильтр." : "Всё, что выкуете в Кузнице или соберёте в сборщике, будет здесь."}
          action={
            !entries.length && (
              <button type="button" className="btn btn-primary" onClick={() => setTab("forge")}>
                🔮 В Кузницу
              </button>
            )
          }
        />
      ) : (
        <div className="mt-3 space-y-1.5 pb-4">
          {list.map((e) => (
            <button key={e.id} type="button" className="flex w-full items-center gap-3 rounded-2xl border border-border bg-panel px-3 py-2.5 text-left active:bg-panel-2" onClick={() => setOpenId(e.id)}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-panel-2 text-xl">{KIND_ICON[e.kind]}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{e.name || "Без названия"}</span>
                <span className="block truncate text-[12px] text-muted">
                  {entitySubtitle(e.entity)} · {new Date(e.createdAt).toLocaleDateString("ru-RU")}
                </span>
              </span>
              {e.starred && <span className="text-accent">★</span>}
            </button>
          ))}
        </div>
      )}

      {open && (
        <Sheet open onClose={() => setOpenId(null)} title={open.name || "Без названия"} full>
          <div className="space-y-3 pt-1">
            <EntityView e={open.entity} />
            {open.prompt && <p className="text-[12px] whitespace-pre-line text-muted">Запрос: {open.prompt}</p>}
            <EntryActions entry={open} onDeleted={() => setOpenId(null)} />
          </div>
        </Sheet>
      )}

      <Sheet open={creating} onClose={() => setCreating(false)} title="Создать вручную">
        <div className="grid gap-2 pt-1 pb-2">
          {(["monster", "item", "spell"] as const).map((k) => (
            <button
              key={k}
              type="button"
              className="btn justify-start text-[16px]"
              onClick={() => {
                setCreating(false);
                openBuilder({ entity: blankEntity(k) });
              }}
            >
              {KIND_ICON[k]} {{ monster: "Существо", item: "Предмет", spell: "Заклинание" }[k]} в сборщике
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
