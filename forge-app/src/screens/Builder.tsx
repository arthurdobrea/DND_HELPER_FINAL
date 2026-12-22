/** Сборщик: существо, предмет или заклинание; сохранение в коллекцию и в NPC. */
import { useEffect, useMemo, useState } from "react";
import { persistBuild, useApp, type BuildTarget } from "@/app";
import { sanitizeItem, sanitizeSpell, type AiEntity, type AiKind } from "@/lib/ai-forge";
import { joinDesc, splitDesc, type TextBlock } from "@/lib/ai-blocks";
import { blankDraft } from "@/lib/forge";
import { uid } from "@/lib/store";
import { Segmented, Sheet } from "@/ui/kit";
import { EntityView, KIND_ICON, KIND_LABEL } from "@/ui/entity";
import { MonsterBuilder } from "./builder/MonsterBuilder";
import { ItemBuilder } from "./builder/ItemBuilder";
import { SpellBuilder } from "./builder/SpellBuilder";

export function blankEntity(kind: AiKind): AiEntity {
  if (kind === "monster") return { kind, draft: { ...blankDraft(), name: "" } };
  if (kind === "spell") return { kind, spell: sanitizeSpell({ name: "", level: 1, school: "evocation", castingTime: "action", range: "60 фт.", duration: "Мгновенная", desc: "" }, `forge:${uid()}`) };
  return { kind, item: sanitizeItem({ name: "", magic: true, rarity: "uncommon", category: "wondrous-item", desc: "" }, `forge:${uid()}`) };
}

const descOf = (e: AiEntity) => (e.kind === "item" ? e.item.desc : e.kind === "spell" ? e.spell.desc : "");

export function BuilderScreen() {
  const { build, openBuilder, addEntries, updateEntry, entries, saveNpc, npcs, openNpc, setTab, toast } = useApp();
  const target: BuildTarget = build ?? { entity: blankEntity("monster") };
  const [entity, setEntity] = useState<AiEntity>(target.entity);
  const [blocks, setBlocks] = useState<TextBlock[]>(() => splitDesc(descOf(target.entity)));
  const [preview, setPreview] = useState(false);

  // Открыли другой объект (из Кузницы/коллекции/NPC) — подхватываем его
  useEffect(() => {
    setEntity(target.entity);
    setBlocks(splitDesc(descOf(target.entity)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build]);

  // Полная сущность с описанием из блоков
  const full = useMemo<AiEntity>(() => {
    if (entity.kind === "item") return { kind: "item", item: { ...entity.item, desc: joinDesc(blocks) } };
    if (entity.kind === "spell") return { kind: "spell", spell: { ...entity.spell, desc: joinDesc(blocks) } };
    return entity;
  }, [entity, blocks]);

  // Черновик переживает закрытие приложения
  useEffect(() => {
    const t = setTimeout(() => persistBuild({ ...target, entity: full }), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);

  const entry = target.entryId ? entries.find((e) => e.id === target.entryId) : undefined;
  const npc = target.npcId ? npcs.find((n) => n.id === target.npcId) : undefined;
  const name = full.kind === "monster" ? full.draft.name : full.kind === "item" ? full.item.name : full.spell.name;

  function switchKind(k: AiKind) {
    if (k === full.kind) return;
    if (name.trim() && !confirm("Начать новый объект? Несохранённые правки текущего пропадут.")) return;
    openBuilder({ entity: blankEntity(k) });
  }

  function save() {
    if (!name.trim()) return toast("Сначала дайте имя");
    if (npc && full.kind === "monster") {
      saveNpc({ ...npc, draft: full.draft });
      toast("NPC обновлён");
      return;
    }
    if (entry) {
      updateEntry(entry.id, { entity: full });
      toast("Сохранено в коллекции");
    } else {
      const [made] = addEntries([{ entity: full, prompt: "🧩 Сборщик" }]);
      openBuilder({ entity: full, entryId: made.id });
      setTab("builder");
      toast("Добавлено в коллекцию");
    }
  }

  function toNpc() {
    if (full.kind !== "monster") return;
    if (!full.draft.name.trim()) return toast("Сначала дайте имя");
    const n = saveNpc({ id: npc?.id, draft: full.draft });
    openNpc(n.id);
    setTab("npc");
    toast(npc ? "NPC обновлён" : "NPC создан");
  }

  return (
    <div className="px-4 pt-3">
      <Segmented value={full.kind} onChange={switchKind} options={(["monster", "item", "spell"] as const).map((k) => ({ id: k, label: `${KIND_ICON[k]} ${KIND_LABEL[k]}` }))} />
      <div className="mt-2 mb-3 flex items-center gap-2 text-[12px] text-muted">
        <span className="min-w-0 flex-1 truncate">
          {npc ? `🎭 NPC: ${npc.draft.name}` : entry ? `📚 Из коллекции: ${entry.name}` : "Новый объект — не сохранён"}
        </span>
        <button type="button" className="chip" onClick={() => (name.trim() && !confirm("Очистить сборщик?") ? null : openBuilder({ entity: blankEntity(full.kind) }))}>
          ⟲ Новый
        </button>
      </div>

      {entity.kind === "monster" && <MonsterBuilder d={entity.draft} onChange={(d) => setEntity({ kind: "monster", draft: d })} />}
      {entity.kind === "item" && <ItemBuilder it={entity.item} onChange={(i) => setEntity({ kind: "item", item: i })} blocks={blocks} onBlocks={setBlocks} />}
      {entity.kind === "spell" && <SpellBuilder s={entity.spell} onChange={(s) => setEntity({ kind: "spell", spell: s })} blocks={blocks} onBlocks={setBlocks} />}

      {/* Панель действий над нижней навигацией */}
      <div className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 -mx-4 mt-2 border-t border-border bg-bg/95 px-4 py-2 backdrop-blur">
        <div className="flex gap-2">
          <button type="button" className="btn px-3" onClick={() => setPreview(true)} aria-label="Карточка">
            👁
          </button>
          {full.kind === "monster" && (
            <button type="button" className="btn flex-1 px-2" onClick={toNpc}>
              🎭 {npc ? "Обновить NPC" : "В NPC"}
            </button>
          )}
          <button type="button" className="btn btn-primary flex-1 px-2" onClick={save}>
            💾 {entry || npc ? "Сохранить" : "В коллекцию"}
          </button>
        </div>
      </div>

      {preview && (
        <Sheet open onClose={() => setPreview(false)} title="Карточка" full>
          <EntityView e={full} />
        </Sheet>
      )}
    </div>
  );
}
