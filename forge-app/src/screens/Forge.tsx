/** Кузница: описание → Gemini → варианты с полной карточкой. */
import { useState } from "react";
import { useApp } from "@/app";
import { AI_KINDS, defaultOptions, type AiKind, type AiOptions } from "@/lib/ai-forge";
import { CLASSES, ITEM_CATEGORIES, MONSTER_TYPES, RARITIES, SCHOOLS, SIZES } from "@/lib/catalog/labels";
import { CR_LIST, crText } from "@/lib/cr";
import { aiGenerate, aiRefine, toEntity } from "@/lib/forge-ai";
import { uid } from "@/lib/store";
import { Chip, Empty, Segmented, options } from "@/ui/kit";
import { EntityView } from "@/ui/entity";
import { EntryActions } from "@/ui/entry-actions";

const PLACEHOLDER: Record<AiKind, string> = {
  monster: "Болотная ведьма-утопленница для группы 5 уровня. Тянет героев под воду, насылает гниль, боится огня…",
  spell: "Заклинание друида 3 круга: из земли вырастают шипастые корни, опутывают врагов и тянут из них жизнь…",
  item: "Кровавый лук: стреляет сгустками крови, у стрел есть интересные модификаторы…",
};
const REFINE: Record<AiKind, string[]> = {
  monster: ["сделай слабее", "сделай сильнее", "добавь легендарные действия", "убери заклинания", "добавь атаку хвостом"],
  spell: ["на круг выше", "добавь концентрацию", "сделай контроль вместо урона", "сделай ритуалом"],
  item: ["сделай редким", "добавь заряды", "добавь проклятие", "сделай оружием", "дешевле"],
};

export function ForgeScreen() {
  const { settings, setSettings, entries, addEntries, setTab, toast } = useApp();
  const [kind, setKind] = useState<AiKind>("monster");
  const [prompts, setPrompts] = useState<Record<AiKind, string>>({ monster: "", spell: "", item: "" });
  const [opts, setOpts] = useState<AiOptions>(defaultOptions);
  const [count, setCount] = useState(1);
  const [ids, setIds] = useState<string[]>([]);
  const [cur, setCur] = useState<string | null>(null);
  const [refine, setRefine] = useState("");
  const [busy, setBusy] = useState<null | "gen" | "refine">(null);
  const [error, setError] = useState<string | null>(null);

  const set = (p: Partial<AiOptions>) => setOpts((o) => ({ ...o, ...p }));
  const variants = ids.map((id) => entries.find((e) => e.id === id)).filter((e): e is NonNullable<typeof e> => !!e);
  const current = variants.find((v) => v.id === cur) ?? variants[0] ?? null;

  async function generate() {
    if (!settings.apiKey) {
      setError("Сначала впишите ключ Gemini во вкладке «Настройки».");
      return;
    }
    setError(null);
    setBusy("gen");
    try {
      const raws = await aiGenerate(settings, kind, prompts[kind], opts, count);
      if (!raws.length) throw new Error("Gemini не вернул ни одного варианта");
      const made = addEntries(raws.map((r) => ({ entity: toEntity(kind, r, `forge:${uid()}`), prompt: prompts[kind].trim() })));
      setIds(made.map((m) => m.id));
      setCur(made[0].id);
      setTimeout(() => document.getElementById("forge-result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сгенерировать");
    } finally {
      setBusy(null);
    }
  }

  async function doRefine(text = refine) {
    if (!current || !text.trim()) return;
    setError(null);
    setBusy("refine");
    try {
      const raw = await aiRefine(settings, current.entity, text);
      const [made] = addEntries([{ entity: toEntity(current.kind, raw, `forge:${uid()}`), prompt: `${current.prompt}\n→ ${text}` }]);
      setIds((l) => [made.id, ...l].slice(0, 6));
      setCur(made.id);
      setRefine("");
      toast("Готово: новый вариант");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось доработать");
    } finally {
      setBusy(null);
    }
  }

  const sel = "input py-2 text-[14px]";
  return (
    <div className="space-y-3 px-4 pt-3">
      <Segmented value={kind} onChange={setKind} options={AI_KINDS.map((k) => ({ id: k.id, label: `${k.icon} ${k.label}` }))} />

      <div className="card space-y-3 p-3">
        <textarea
          value={prompts[kind]}
          onChange={(e) => setPrompts((p) => ({ ...p, [kind]: e.target.value }))}
          rows={4}
          placeholder={PLACEHOLDER[kind]}
          className="input resize-none text-[15px] leading-relaxed"
        />
        <div className="grid grid-cols-2 gap-2">
          {kind === "monster" && (
            <>
              <select value={opts.cr} onChange={(e) => set({ cr: e.target.value })} className={sel}>
                <option value="">CR — любой</option>
                {CR_LIST.map((c) => (
                  <option key={c} value={c}>
                    CR {crText(c)}
                  </option>
                ))}
              </select>
              <select value={opts.type} onChange={(e) => set({ type: e.target.value })} className={sel}>
                <option value="">Тип — любой</option>
                {options(MONSTER_TYPES)}
              </select>
              <select value={opts.size} onChange={(e) => set({ size: e.target.value })} className={`${sel} col-span-2`}>
                <option value="">Размер — любой</option>
                {options(SIZES)}
              </select>
              <div className="col-span-2 flex flex-wrap items-center gap-1.5">
                <Chip on={opts.casting} onClick={() => set({ casting: !opts.casting })}>
                  🪄 колдует
                </Chip>
                <Chip on={opts.legendary} onClick={() => set({ legendary: !opts.legendary })}>
                  👑 легенд.
                </Chip>
              </div>
            </>
          )}
          {kind === "spell" && (
            <>
              <select value={opts.level} onChange={(e) => set({ level: e.target.value })} className={sel}>
                <option value="">Круг — любой</option>
                <option value="0">Заговор</option>
                {Array.from({ length: 9 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {i + 1} круг
                  </option>
                ))}
              </select>
              <select value={opts.school} onChange={(e) => set({ school: e.target.value })} className={sel}>
                <option value="">Школа — любая</option>
                {options(SCHOOLS)}
              </select>
              <select value={opts.cls} onChange={(e) => set({ cls: e.target.value })} className={`${sel} col-span-2`}>
                <option value="">Класс — любой</option>
                {options(CLASSES)}
              </select>
            </>
          )}
          {kind === "item" && (
            <>
              <select value={opts.rarity} onChange={(e) => set({ rarity: e.target.value })} className={sel}>
                <option value="">Редкость — любая</option>
                {options(RARITIES)}
              </select>
              <select value={opts.category} onChange={(e) => set({ category: e.target.value })} className={sel}>
                <option value="">Категория — любая</option>
                {options(ITEM_CATEGORIES)}
              </select>
              <div className="col-span-2">
                <Chip on={opts.attune} onClick={() => set({ attune: !opts.attune })}>
                  🔗 требует настройки
                </Chip>
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="w-28">
            <Segmented small value={count} onChange={setCount} options={[1, 2, 3].map((n) => ({ id: n, label: String(n) }))} />
          </div>
          <div className="flex-1">
            <Segmented
              small
              value={settings.quality}
              onChange={(q) => setSettings({ ...settings, quality: q })}
              options={[
                { id: "fast", label: "⚡ Быстро" },
                { id: "quality", label: "💎 Лучше" },
              ]}
            />
          </div>
        </div>
        <button type="button" className={`btn btn-primary w-full py-3 text-[17px] ${busy === "gen" ? "forging" : ""}`} disabled={!!busy} onClick={() => void generate()}>
          {busy === "gen" ? "⚒️ Куём…" : "🔮 Выковать"}
        </button>
      </div>

      {error && <p className="rounded-xl border border-red-800/60 bg-red-950/40 p-3 text-sm text-red-200">{error}</p>}

      <div id="forge-result" className="scroll-mt-20" />
      {variants.length > 1 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {variants.map((v, i) => (
            <Chip key={v.id} on={current?.id === v.id} onClick={() => setCur(v.id)}>
              {i + 1}. {v.name}
            </Chip>
          ))}
        </div>
      )}

      {current ? (
        <div className={`space-y-3 pb-4 ${busy ? "opacity-60" : ""}`}>
          <EntityView e={current.entity} />
          <div className="card space-y-2 p-3">
            <div className="flex gap-2">
              <input
                value={refine}
                onChange={(e) => setRefine(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void doRefine()}
                placeholder="Что изменить? «сделай слабее»…"
                className="input py-2 text-[14px]"
              />
              <button type="button" className="btn shrink-0 px-3" disabled={!!busy || !refine.trim()} onClick={() => void doRefine()}>
                {busy === "refine" ? "…" : "✨"}
              </button>
            </div>
            <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3">
              {REFINE[current.kind].map((h) => (
                <Chip key={h} onClick={() => void doRefine(h)}>
                  {h}
                </Chip>
              ))}
            </div>
          </div>
          <button type="button" className="btn w-full" disabled={!!busy} onClick={() => void generate()}>
            🔄 Ещё вариант по тому же описанию
          </button>
          <EntryActions entry={current} />
        </div>
      ) : (
        !busy && (
          <Empty
            icon="⚒️"
            title="Что выкуем сегодня?"
            text="Опишите монстра, заклинание или предмет — Gemini соберёт полную карточку. Числа атак и Сл у существ пересчитываются по правилам."
            action={
              <button type="button" className="btn" onClick={() => setTab("collection")}>
                📚 Открыть коллекцию
              </button>
            }
          />
        )
      )}
    </div>
  );
}
