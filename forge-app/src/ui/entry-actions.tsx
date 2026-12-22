/** Действия с записью коллекции: правка текста, сборщик, избранное, NPC, поделиться, удалить. */
import { useState } from "react";
import { useApp } from "@/app";
import type { Entry } from "@/lib/store";
import type { AiEntity } from "@/lib/ai-forge";
import { entityToText, shareText } from "@/lib/share";
import { QuickTextEdit } from "@/ui/entity";

export function EntryActions({ entry, onDeleted }: { entry: Entry; onDeleted?: () => void }) {
  const { updateEntry, removeEntry, openBuilder, saveNpc, openNpc, setTab, toast } = useApp();
  const [editing, setEditing] = useState(false);

  const save = (e: AiEntity) => {
    updateEntry(entry.id, { entity: e });
    setEditing(false);
    toast("Сохранено");
  };
  const toNpc = () => {
    if (entry.entity.kind !== "monster") return;
    const npc = saveNpc({ draft: structuredClone(entry.entity.draft) });
    openNpc(npc.id);
    setTab("npc");
    toast("NPC создан");
  };
  const share = async () => {
    const r = await shareText(entry.name, entityToText(entry.entity)).catch(() => null);
    if (r === "copied") toast("Текст скопирован");
  };

  const b = "btn px-2 text-[14px]";
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={b} onClick={() => setEditing(true)}>
          ✏️ Текст
        </button>
        <button type="button" className={`${b} btn-primary`} onClick={() => openBuilder({ entity: structuredClone(entry.entity), entryId: entry.id })}>
          🧩 В сборщик
        </button>
        {entry.kind === "monster" && (
          <button type="button" className={`${b} col-span-2`} onClick={toNpc}>
            🎭 Сделать NPC
          </button>
        )}
        <button type="button" className={`${b} ${entry.starred ? "text-accent" : ""}`} onClick={() => updateEntry(entry.id, { starred: !entry.starred })}>
          {entry.starred ? "★ В избранном" : "☆ В избранное"}
        </button>
        <button type="button" className={b} onClick={() => void share()}>
          📤 Поделиться
        </button>
        {onDeleted && (
          <button
            type="button"
            className={`${b} btn-danger col-span-2`}
            onClick={() => {
              if (!confirm(`Удалить «${entry.name}»?`)) return;
              removeEntry(entry.id);
              onDeleted();
            }}
          >
            🗑 Удалить
          </button>
        )}
      </div>
      {editing && <QuickTextEdit e={entry.entity} onSave={save} onClose={() => setEditing(false)} />}
    </>
  );
}
