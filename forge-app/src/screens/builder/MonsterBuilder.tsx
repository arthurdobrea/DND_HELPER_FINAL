/** Сборщик существа: шапка, характеристики, владения, способности по «дорожкам», шаблоны и ИИ-способность. */
import { useMemo, useState } from "react";
import { useApp } from "@/app";
import { ABILITY_KEYS, ABILITY_LABELS, SKILLS, mod, type AbilityKey } from "@/lib/character";
import { ALIGN_LAW, ALIGN_MORAL, MONSTER_TYPES, SIZES } from "@/lib/catalog/labels";
import { CR_LIST, crText, estimateCr, profBonus } from "@/lib/cr";
import { abilityView, buildMonster, rid, SECTION_LABEL, type ForgeAbility, type ForgeDraft, type Section } from "@/lib/forge";
import { TEMPLATES } from "@/lib/forge-templates";
import { aiAbility } from "@/lib/forge-ai";
import { StatBlock } from "@/components/StatBlock";
import { Chip, Field, SectionTitle, Sheet, Stepper, Toggles, options } from "@/ui/kit";
import { AbilityEditor } from "./AbilityEditor";

const LANES: { id: Section; icon: string; color: string }[] = [
  { id: "action", icon: "⚔️", color: "#c2410c" },
  { id: "bonus", icon: "⚡", color: "#ca8a04" },
  { id: "reaction", icon: "🛡️", color: "#0284c7" },
  { id: "legendary", icon: "👑", color: "#9333ea" },
  { id: "special", icon: "✦", color: "#16a34a" },
];
const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function MonsterBuilder({ d, onChange }: { d: ForgeDraft; onChange: (d: ForgeDraft) => void }) {
  const { settings, toast } = useApp();
  const [editId, setEditId] = useState<string | null>(null);
  const [adding, setAdding] = useState<Section | null>(null);
  const [preview, setPreview] = useState(false);
  const [wish, setWish] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const set = (p: Partial<ForgeDraft>) => onChange({ ...d, ...p });
  const monster = useMemo(() => buildMonster(d), [d]);
  const est = useMemo(() => estimateCr(monster, d.multiattack), [monster, d.multiattack]);
  const pb = profBonus(d.cr);
  const editing = d.abilities.find((a) => a.id === editId) ?? null;

  const addAbility = (a: ForgeAbility, multiattack?: number) => {
    onChange({ ...d, abilities: [...d.abilities, a], ...(multiattack ? { multiattack } : {}) });
    setAdding(null);
    setEditId(a.id);
  };
  const updAbility = (a: ForgeAbility) => set({ abilities: d.abilities.map((x) => (x.id === a.id ? a : x)) });
  const move = (id: string, dir: -1 | 1) => {
    const list = [...d.abilities];
    const i = list.findIndex((x) => x.id === id);
    const sec = list[i].section;
    let j = i + dir;
    while (j >= 0 && j < list.length && list[j].section !== sec) j += dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    set({ abilities: list });
  };

  async function aiNew(section: Section) {
    setAiBusy(true);
    try {
      const a = await aiAbility(settings, d, wish, section);
      setWish("");
      addAbility({ ...a, section: a.kind === "spells" ? "special" : a.section });
      toast("Способность готова");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Не удалось");
    } finally {
      setAiBusy(false);
    }
  }

  const blank = (section: Section, kind: ForgeAbility["kind"]): ForgeAbility => {
    const id = rid();
    if (kind === "attack") return { id, kind, section, name: "Удар", ranged: false, spell: false, abil: "str", reach: "5 фт.", dice: "1d8", dmgType: "slashing", extraDice: "", extraType: "fire", usage: "" };
    if (kind === "save") return { id, kind, section, name: "Дыхание", dcAbil: "con", saveAbil: "dex", shape: "конус 30 фт.", dice: "6d6", dmgType: "fire", half: true, effect: "", usage: "Перезарядка 5–6" };
    if (kind === "spells") return { id, kind, section: "special", name: "Колдовство", abil: "cha", slots: [3, 2, 0, 0, 0, 0, 0, 0, 0], spells: [] };
    return { id, kind: "text", section, name: "Новая способность", desc: "" };
  };

  const sel = "input py-2 text-[14px]";
  return (
    <div className="space-y-1 pb-4">
      {/* Шапка */}
      <div className="card space-y-3 p-3" style={{ borderTop: "3px solid var(--accent)" }}>
        <input value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Имя существа…" className="input h-display py-2 text-2xl" />
        <div className="grid grid-cols-2 gap-2">
          <select value={d.size} onChange={(e) => set({ size: e.target.value })} className={sel}>
            {options(SIZES)}
          </select>
          <select value={d.type} onChange={(e) => set({ type: e.target.value })} className={sel}>
            {options(MONSTER_TYPES)}
          </select>
          <select value={d.law} onChange={(e) => set({ law: e.target.value })} className={sel}>
            <option value="">любое</option>
            {options(ALIGN_LAW)}
          </select>
          <select value={d.moral} onChange={(e) => set({ moral: e.target.value })} className={sel}>
            <option value="">любая</option>
            {options(ALIGN_MORAL)}
          </select>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Field label="КД">
            <Stepper value={d.ac} min={1} max={40} onChange={(n) => set({ ac: n })} />
          </Field>
          <Field label="Хиты">
            <Stepper value={d.hp} min={1} max={9999} step={5} onChange={(n) => set({ hp: n })} />
          </Field>
          <Field label="CR">
            <select value={d.cr} onChange={(e) => set({ cr: Number(e.target.value) })} className={`${sel} text-center`}>
              {CR_LIST.map((c) => (
                <option key={c} value={c}>
                  {crText(c)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <input value={d.armorDesc} onChange={(e) => set({ armorDesc: e.target.value })} placeholder="Доспех: природный доспех…" className={sel} />
        <div className="grid grid-cols-3 gap-2">
          {(["walk", "fly", "swim"] as const).map((k) => (
            <Field key={k} label={{ walk: "Скорость", fly: "Полёт", swim: "Плавание" }[k]}>
              <Stepper value={d.speed[k]} max={400} step={5} onChange={(n) => set({ speed: { ...d.speed, [k]: n } })} />
            </Field>
          ))}
        </div>
      </div>

      {/* CR */}
      <div className={`mt-3 flex items-center gap-2 rounded-xl border p-2.5 text-[13px] ${Math.abs(CR_LIST.indexOf(est.cr) - CR_LIST.indexOf(d.cr)) <= 1 ? "border-emerald-700/50 text-emerald-200" : "border-amber-700/50 text-amber-200"}`}>
        <span className="flex-1">
          Цель CR <b>{crText(d.cr)}</b> · оценка <b>≈ {crText(est.cr)}</b> · урон ≈ {Math.round(est.dpr)}/раунд · БМ {signed(pb)}
        </span>
        {est.cr !== d.cr && (
          <button type="button" className="chip" onClick={() => set({ cr: est.cr })}>
            = {crText(est.cr)}
          </button>
        )}
      </div>

      <SectionTitle>Характеристики</SectionTitle>
      <div className="grid grid-cols-3 gap-2">
        {ABILITY_KEYS.map((k: AbilityKey) => (
          <div key={k} className="card p-2 text-center">
            <div className="text-[11px] font-semibold tracking-wider text-muted">{ABILITY_LABELS[k].short}</div>
            <div className="h-display text-2xl text-accent">{signed(mod(d.scores[k]))}</div>
            <Stepper value={d.scores[k]} min={1} max={30} onChange={(n) => set({ scores: { ...d.scores, [k]: n } })} />
          </div>
        ))}
      </div>

      <SectionTitle>Владения</SectionTitle>
      <Field label="Спасброски">
        <Toggles map={Object.fromEntries(ABILITY_KEYS.map((k) => [k, ABILITY_LABELS[k].short]))} value={d.saves} onChange={(v) => set({ saves: v as AbilityKey[] })} />
      </Field>
      <div className="h-2" />
      <Field label="Навыки">
        <Toggles map={Object.fromEntries(SKILLS.map((s) => [s.key, s.label]))} value={d.skills} onChange={(v) => set({ skills: v as ForgeDraft["skills"] })} />
      </Field>

      <SectionTitle>Защита и чувства</SectionTitle>
      <div className="space-y-2">
        {(
          [
            ["resistances", "Сопротивления"],
            ["immunities", "Иммунитет к урону"],
            ["vulnerabilities", "Уязвимости"],
            ["conditionImmunities", "Иммунитет к состояниям"],
            ["senses", "Чувства"],
            ["languages", "Языки"],
          ] as const
        ).map(([k, l]) => (
          <input key={k} value={d[k]} onChange={(e) => set({ [k]: e.target.value } as Partial<ForgeDraft>)} placeholder={l} className={sel} />
        ))}
      </div>

      <SectionTitle
        right={
          <span className="flex items-center gap-1 text-xs text-muted">
            атак за ход
            <span className="w-24">
              <Stepper value={d.multiattack} min={1} max={8} onChange={(n) => set({ multiattack: n })} />
            </span>
          </span>
        }
      >
        Способности
      </SectionTitle>
      <div className="space-y-3">
        {LANES.map((lane) => {
          const list = d.abilities.filter((a) => (a.kind === "spells" ? "special" : a.section) === lane.id);
          return (
            <div key={lane.id}>
              <div className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold" style={{ color: lane.color }}>
                {lane.icon} {SECTION_LABEL[lane.id]}
                <span className="text-muted">· {list.length}</span>
                <button type="button" className="chip ml-auto" onClick={() => setAdding(lane.id)}>
                  ＋ Добавить
                </button>
              </div>
              <div className="space-y-1.5">
                {list.map((a) => {
                  const v = abilityView(d, a);
                  return (
                    <div key={a.id} className="flex items-stretch overflow-hidden rounded-xl border border-border bg-panel" style={{ borderLeft: `4px solid ${lane.color}` }}>
                      <button type="button" className="min-w-0 flex-1 px-3 py-2 text-left" onClick={() => setEditId(a.id)}>
                        <div className="truncate text-[15px] font-semibold">{v.name}</div>
                        <div className="line-clamp-2 text-[12px] leading-snug text-muted">{v.desc}</div>
                      </button>
                      <div className="flex flex-col border-l border-border">
                        <button type="button" className="flex-1 px-2.5 text-muted" onClick={() => move(a.id, -1)} aria-label="Выше">
                          ▲
                        </button>
                        <button type="button" className="flex-1 px-2.5 text-muted" onClick={() => move(a.id, 1)} aria-label="Ниже">
                          ▼
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {d.abilities.some((a) => a.section === "legendary") && (
        <Field label="Вступление к легендарным действиям (пусто — стандартное)" className="mt-3">
          <textarea value={d.legendaryDesc} onChange={(e) => set({ legendaryDesc: e.target.value })} rows={2} className="input resize-y text-[14px]" />
        </Field>
      )}

      <button type="button" className="btn mt-4 w-full" onClick={() => setPreview(true)}>
        👁 Статблок целиком
      </button>

      {editing && (
        <AbilityEditor
          a={editing}
          d={d}
          onChange={updAbility}
          onDelete={() => {
            set({ abilities: d.abilities.filter((x) => x.id !== editing.id) });
            setEditId(null);
          }}
          onDuplicate={() => {
            const copy = { ...structuredClone(editing), id: rid() };
            set({ abilities: [...d.abilities, copy] });
            setEditId(copy.id);
          }}
          onClose={() => setEditId(null)}
        />
      )}

      {adding && (
        <Sheet open onClose={() => setAdding(null)} title={`＋ ${SECTION_LABEL[adding]}`} full>
          <div className="space-y-4 pt-1">
            <div className="card space-y-2 border-violet-700/50 p-3">
              <div className="text-[13px] font-semibold text-violet-300">✨ Придумать с ИИ — под тему и силу существа</div>
              <input value={wish} onChange={(e) => setWish(e.target.value)} placeholder="Пожелание (необязательно): «ядовитый плевок»" className="input py-2 text-[14px]" />
              <button type="button" className={`btn w-full border-violet-600 ${aiBusy ? "forging" : ""}`} disabled={aiBusy || !settings.apiKey} onClick={() => void aiNew(adding)}>
                {aiBusy ? "Придумываю…" : settings.apiKey ? "✨ Придумать" : "Нужен ключ в Настройках"}
              </button>
            </div>
            <div>
              <div className="label">С нуля</div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn text-sm" onClick={() => addAbility(blank(adding, "attack"))}>
                  ⚔️ Атака
                </button>
                <button type="button" className="btn text-sm" onClick={() => addAbility(blank(adding, "save"))}>
                  💥 Область
                </button>
                <button type="button" className="btn text-sm" onClick={() => addAbility(blank(adding, "text"))}>
                  📜 Текст
                </button>
                <button type="button" className="btn text-sm" disabled={d.abilities.some((a) => a.kind === "spells")} onClick={() => addAbility(blank(adding, "spells"))}>
                  🪄 Колдовство
                </button>
              </div>
            </div>
            {(["Атаки", "Области", "Мультиатака", "Особенности и реакции"] as const).map((g) => (
              <div key={g}>
                <div className="label">{g}</div>
                <div className="space-y-1.5">
                  {TEMPLATES.filter((t) => t.group === g).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="flex w-full items-center gap-3 rounded-xl border border-border bg-panel px-3 py-2 text-left active:bg-panel-2"
                      onClick={() => {
                        const a = t.make();
                        addAbility({ ...a, section: a.kind === "spells" || t.section !== "action" ? a.section : adding === "special" ? a.section : adding }, t.multiattack);
                      }}
                    >
                      <span className="text-xl">{t.icon}</span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold">{t.title}</span>
                        <span className="block text-[12px] text-muted">{t.hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-1.5">
              <Chip onClick={() => setAdding(null)}>Закрыть</Chip>
            </div>
          </div>
        </Sheet>
      )}

      {preview && (
        <Sheet open onClose={() => setPreview(false)} title="Статблок" full>
          <StatBlock m={monster} lang="ru" />
        </Sheet>
      )}
    </div>
  );
}
