"use client";

import { ToBattle } from "@/components/battle/ToBattle";
import { PageHead } from "@/components/PageHead";
import { Ico } from "@/components/Ico";
import { useMemo, useState, useTransition } from "react";
import { aiDelete, aiGenerate, aiGiveToHero, aiHistory, aiItemToShop, aiRefine, aiStar, aiUpdate, type AiResult } from "@/app/ai-forge-actions";
import type { HeroPick } from "@/lib/heroes";
import { createForgedNpc } from "@/app/forge-actions";
import { stashCatch } from "@/app/fishing-actions";
import { AI_KINDS, defaultOptions, entitySubtitle, fishingTierOf, type AiCreation, type AiEntity, type AiKind, type AiOptions, type AiQuality } from "@/lib/ai-forge";
import { ItemText, MonsterText, SpellText, applyRows, rowsFromDraft, type AbilityRow } from "@/components/ai/AiEditor";
import Link from "next/link";
import { CLASSES, ITEM_CATEGORIES, MONSTER_TYPES, RARITIES, SCHOOLS, SIZES } from "@/lib/catalog/labels";
import { CR_LIST, crText, estimateCr } from "@/lib/cr";
import { buildMonster, type ForgeDraft } from "@/lib/forge";
import { TIER_BY_ID } from "@/lib/fishing";
import { StatBlock } from "@/components/StatBlock";
import { SpellCard } from "@/components/SpellCard";
import { ItemCard } from "@/components/ItemCard";

const PLACEHOLDER: Record<AiKind, string> = {
  monster: "Болотная ведьма-утопленница для группы 5 уровня. Тянет героев под воду, насылает гниль, боится огня…",
  spell: "Заклинание друида 3 круга: из земли вырастают шипастые корни, опутывают врагов и тянут из них жизнь…",
  item: "Гарпун, который возвращается в руку и подтягивает пойманное существо к владельцу…",
};
const REFINE_HINTS: Record<AiKind, string[]> = {
  monster: ["сделай слабее", "сделай сильнее", "добавь легендарные действия", "убери заклинания", "добавь атаку хвостом"],
  spell: ["сделай на круг выше", "добавь концентрацию", "убери урон, сделай контроль", "сделай ритуалом"],
  item: ["сделай редким", "добавь заряды", "добавь проклятие", "сделай оружием", "сделай дешевле"],
};

const options = (map: Record<string, string>) =>
  Object.entries(map).map(([k, v]) => (
    <option key={k} value={k}>
      {v}
    </option>
  ));

const fileName = (s: string) => `${(s.trim() || "NPC").replace(/[\\/:*?"<>|]+/g, "_")}.pdf`;
const isRedirect = (e: unknown) => !!e && typeof e === "object" && "digest" in e && String((e as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT");

/** Горн над формой: единственная картинка страницы. */
function ForgeFire() {
  return (
    <svg viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" className="block h-28 w-full rounded-[14px]" aria-hidden="true">
      <path d="M0 0h400v120H0z" fill="#5a1626" />
      <path d="M0 120V70c60-30 90 10 140-10s80-50 130-20 80 0 130 20v60z" fill="#b13a24" />
      <path d="M60 120c0-40 40-40 50-70 20 30 30 20 40 0 10 40 40 30 60-10 0 40 40 30 50 10 10 30 40 40 50 70z" fill="#ff8a3c" />
      <path d="M120 120c0-26 30-30 40-52 14 26 34 14 44-6 4 30 34 34 40 58z" fill="#ffd27a" />
      <path d="M112 60h176v16c-26 0-40 8-44 20h22v24H146V96h22c-6-14-30-18-56-36z" fill="#1d0a14" />
      <path d="M112 60h176v6H122z" fill="#8a5468" />
      <g fill="#ffe3a8">
        <circle cx="92" cy="40" r="2.5" />
        <circle cx="300" cy="34" r="3" />
        <circle cx="332" cy="60" r="2" />
        <circle cx="216" cy="26" r="2.5" />
      </g>
    </svg>
  );
}

export function AiForge({ initialHistory, enabled, openId, heroes = [] }: { initialHistory: AiCreation[]; enabled: boolean; openId?: number; heroes?: HeroPick[] }) {
  const [kind, setKind] = useState<AiKind>(() => initialHistory.find((c) => c.id === openId)?.kind ?? "monster");
  const [prompts, setPrompts] = useState<Record<AiKind, string>>({ monster: "", spell: "", item: "" });
  const [opts, setOpts] = useState<AiOptions>(defaultOptions);
  const [count, setCount] = useState(1);
  const [quality, setQuality] = useState<AiQuality>("fast");
  const [variants, setVariants] = useState<AiCreation[]>([]);
  const [current, setCurrent] = useState<AiCreation | null>(() => initialHistory.find((c) => c.id === openId) ?? null);
  const [refine, setRefine] = useState("");
  const [history, setHistory] = useState<AiCreation[]>(initialHistory);
  const [histFilter, setHistFilter] = useState<"all" | "star" | AiKind>("all");
  const [busy, setBusy] = useState<null | "gen" | "refine">(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Правка «как текст»: рабочая копия сущности и (для монстра) строки способностей
  const [editing, setEditing] = useState<AiEntity | null>(null);
  const [rows, setRows] = useState<AbilityRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [heroId, setHeroId] = useState<number>(heroes[0]?.id ?? 0);
  const [giving, setGiving] = useState(false);

  async function giveToHero() {
    if (!current || !heroId) return;
    setGiving(true);
    setError(null);
    try {
      const err = await aiGiveToHero(current.id, heroId);
      if (err) setError(err);
      else say(`Отдано: ${heroes.find((h) => h.id === heroId)?.name ?? "герою"} получит в приложении`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось отдать");
    } finally {
      setGiving(false);
    }
  }

  const set = (p: Partial<AiOptions>) => setOpts((o) => ({ ...o, ...p }));
  const say = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((n) => (n === msg ? null : n)), 4000);
  };

  async function run(fn: () => Promise<AiResult>, mode: "gen" | "refine") {
    setError(null);
    setNotice(null);
    setBusy(mode);
    try {
      const res = await fn();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (mode === "gen") setVariants(res.items);
      else setVariants((v) => [...res.items, ...v].slice(0, 6));
      open(res.items[0] ?? null);
      if (mode === "refine") setRefine("");
      setHistory((h) => [...res.items, ...h]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка генерации");
    } finally {
      setBusy(null);
    }
  }

  const generate = () => run(() => aiGenerate({ kind, prompt: prompts[kind], options: opts, count, quality }), "gen");
  const doRefine = (text = refine) => {
    if (current && text.trim()) void run(() => aiRefine({ id: current.id, instruction: text, quality }), "refine");
  };

  function startEdit() {
    if (!current) return;
    setEditing(structuredClone(current.entity));
    setRows(current.entity.kind === "monster" ? rowsFromDraft(current.entity.draft) : []);
    setError(null);
  }
  const stopEdit = () => {
    setEditing(null);
    setRows([]);
  };
  const open = (c: AiCreation | null) => {
    stopEdit();
    setCurrent(c);
  };

  async function saveEdit() {
    if (!current || !editing) return;
    setSaving(true);
    setError(null);
    try {
      const entity: AiEntity = editing.kind === "monster" ? { kind: "monster", draft: applyRows(editing.draft, rows) } : editing;
      const res = await aiUpdate(current.id, entity);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const upd = (x: AiCreation) => (x.id === res.item.id ? res.item : x);
      setHistory((h) => h.map(upd));
      setVariants((v) => v.map(upd));
      setCurrent(res.item);
      stopEdit();
      say("Правки сохранены");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить правки");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStar(c: AiCreation) {
    const next = !c.starred;
    await aiStar(c.id, next);
    const upd = (x: AiCreation) => (x.id === c.id ? { ...x, starred: next } : x);
    setHistory((h) => h.map(upd));
    setVariants((v) => v.map(upd));
    setCurrent((cur) => (cur && cur.id === c.id ? { ...cur, starred: next } : cur));
  }

  async function remove(c: AiCreation) {
    if (!confirm(`Удалить «${c.name}» из истории?`)) return;
    await aiDelete(c.id);
    setHistory((h) => h.filter((x) => x.id !== c.id));
    setVariants((v) => v.filter((x) => x.id !== c.id));
    if (current?.id === c.id) open(null);
  }

  function createNpc(d: ForgeDraft) {
    setError(null);
    start(async () => {
      try {
        await createForgedNpc(d);
      } catch (e) {
        if (isRedirect(e)) throw e; // переход на страницу NPC — это не ошибка
        setError(e instanceof Error ? e.message : "Не удалось создать NPC");
      }
    });
  }

  async function pdf(d: ForgeDraft) {
    setError(null);
    try {
      const res = await fetch("/api/npcs/pdf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ draft: d }) });
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `Ошибка ${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName(d.name);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось собрать PDF");
    }
  }

  async function toShop(c: AiCreation) {
    const r = await aiItemToShop(c.id);
    if (r.ok) say("Предмет добавлен в магазин");
    else setError(r.error ?? "Не удалось добавить в магазин");
  }

  async function toFishing(c: AiCreation) {
    if (c.entity.kind !== "item") return;
    const it = c.entity.item;
    const tier = fishingTierOf(it);
    try {
      await stashCatch({ tier, kind: "item", value: null, item: it, aiId: c.id });
      say(`Добавлено в заготовки рыбалки: ${TIER_BY_ID[tier].title}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось добавить в заготовки");
    }
  }

  // Статблок и оценка CR текущего монстра
  const draft = current?.entity.kind === "monster" ? current.entity.draft : null;
  const monster = useMemo(() => (draft ? buildMonster(draft) : null), [draft]);
  const est = useMemo(() => (monster && draft ? estimateCr(monster, draft.multiattack) : null), [monster, draft]);
  const crGap = est && draft ? CR_LIST.indexOf(est.cr) - CR_LIST.indexOf(draft.cr) : 0;

  const shownHistory = history.filter((c) => (histFilter === "all" ? true : histFilter === "star" ? c.starred : c.kind === histFilter));
  const icon = (k: AiKind) => AI_KINDS.find((x) => x.id === k)?.icon ?? "";
  const sel = "input py-1 text-sm";

  return (
    <>
    <PageHead title="Кузница" sub="Опишите словами, Gemini соберёт карточку, а числа посчитаются по правилам." />
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(19rem,4fr)_minmax(0,8fr)]">
      <div className="min-w-0 space-y-4">
        <ForgeFire />
        {/* ===== Тип ===== */}
        <div className="seg">
          {AI_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setKind(k.id)}
              data-on={kind === k.id}
            >
              <Ico e={k.icon} /> {k.label}
            </button>
          ))}
        </div>

        <div className="-mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
          Собрать вручную, без ИИ:
          <Link href="/npcs/builder" className="hover:text-accent">
            <Ico e="🐲" /> существо
          </Link>
          <Link href="/ai-forge/build/new?kind=spell" className="hover:text-accent">
            <Ico e="✨" /> заклинание
          </Link>
          <Link href="/ai-forge/build/new?kind=item" className="hover:text-accent">
            <Ico e="🗡️" /> предмет
          </Link>
        </div>

        {/* ===== Описание и параметры ===== */}
        <section className="card space-y-3 p-4">
          {!enabled && (
            <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-sm text-amber-200">ИИ выключен: впишите GEMINI_API_KEY в файл .env и перезапустите приложение.</p>
          )}
          <textarea
            value={prompts[kind]}
            onChange={(e) => setPrompts((p) => ({ ...p, [kind]: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !busy) void generate();
            }}
            rows={5}
            maxLength={2000}
            placeholder={PLACEHOLDER[kind]}
            className="input w-full resize-y text-base leading-relaxed"
          />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {kind === "monster" && (
              <>
                <select value={opts.cr} onChange={(e) => set({ cr: e.target.value })} className={sel} aria-label="CR">
                  <option value="">CR — любой</option>
                  {CR_LIST.map((c) => (
                    <option key={c} value={c}>
                      CR {crText(c)}
                    </option>
                  ))}
                </select>
                <select value={opts.type} onChange={(e) => set({ type: e.target.value })} className={sel} aria-label="Тип">
                  <option value="">Тип — любой</option>
                  {options(MONSTER_TYPES)}
                </select>
                <select value={opts.size} onChange={(e) => set({ size: e.target.value })} className={sel} aria-label="Размер">
                  <option value="">Размер — любой</option>
                  {options(SIZES)}
                </select>
                <label className="flex items-center gap-1.5 text-muted">
                  <input type="checkbox" checked={opts.casting} onChange={(e) => set({ casting: e.target.checked })} /> колдует
                </label>
                <label className="flex items-center gap-1.5 text-muted">
                  <input type="checkbox" checked={opts.legendary} onChange={(e) => set({ legendary: e.target.checked })} /> легендарный
                </label>
              </>
            )}
            {kind === "spell" && (
              <>
                <select value={opts.level} onChange={(e) => set({ level: e.target.value })} className={sel} aria-label="Круг">
                  <option value="">Круг — любой</option>
                  <option value="0">Заговор</option>
                  {Array.from({ length: 9 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1} круг
                    </option>
                  ))}
                </select>
                <select value={opts.school} onChange={(e) => set({ school: e.target.value })} className={sel} aria-label="Школа">
                  <option value="">Школа — любая</option>
                  {options(SCHOOLS)}
                </select>
                <select value={opts.cls} onChange={(e) => set({ cls: e.target.value })} className={sel} aria-label="Класс">
                  <option value="">Класс — любой</option>
                  {options(CLASSES)}
                </select>
              </>
            )}
            {kind === "item" && (
              <>
                <select value={opts.rarity} onChange={(e) => set({ rarity: e.target.value })} className={sel} aria-label="Редкость">
                  <option value="">Редкость — любая</option>
                  {options(RARITIES)}
                </select>
                <select value={opts.category} onChange={(e) => set({ category: e.target.value })} className={sel} aria-label="Категория">
                  <option value="">Категория — любая</option>
                  {options(ITEM_CATEGORIES)}
                </select>
                <label className="flex items-center gap-1.5 text-muted">
                  <input type="checkbox" checked={opts.attune} onChange={(e) => set({ attune: e.target.checked })} /> требует настройки
                </label>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3 text-sm">
            <label className="flex items-center gap-1.5 text-muted">
              Вариантов
              <select value={count} onChange={(e) => setCount(Number(e.target.value))} className={sel}>
                {[1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <div className="seg min-w-0 flex-1">
              {(
                [
                  ["fast", "Быстро", "Модель из GEMINI_MODEL (Flash-Lite): дёшево, около 0,4 цента за монстра"],
                  ["quality", "Качественнее", "Модель из GEMINI_MODEL_QUALITY (3.5 Flash): умнее, около 2–3 центов за монстра"],
                ] as const
              ).map(([q, label, title]) => (
                <button key={q} type="button" title={title} onClick={() => setQuality(q)} data-on={quality === q}>
                  {label}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-primary min-h-12 w-full text-base" disabled={!!busy || !enabled} onClick={() => void generate()}>
              {busy === "gen" ? "Куём…" : <><Ico e="🔮" /> {"Выковать"}</>}
            </button>
          </div>
        </section>

      {/* ===== История ===== */}
      <aside className="card flex max-h-[34rem] flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border p-3">
          <span className="font-display text-lg">История</span>
          <select value={histFilter} onChange={(e) => setHistFilter(e.target.value as typeof histFilter)} className="input ml-auto py-1 text-xs" aria-label="Фильтр истории">
            <option value="all">все</option>
            <option value="star">★ избранное</option>
            {AI_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label.toLowerCase()}
              </option>
            ))}
          </select>
          <button type="button" className="text-xs text-muted hover:text-text" title="Обновить" onClick={() => void aiHistory().then(setHistory)}>
            ⟳
          </button>
        </div>
        <ul className="flex-1 overflow-y-auto">
          {shownHistory.length === 0 && <li className="p-4 text-center text-sm text-muted">Пока пусто</li>}
          {shownHistory.map((c) => (
            <li key={c.id} className={`group flex items-center gap-2 border-b border-border px-3 py-2 text-sm ${current?.id === c.id ? "bg-panel-2" : "hover:bg-panel-2/60"}`}>
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => {
                  open(c);
                  setKind(c.kind);
                  setVariants((v) => (v.some((x) => x.id === c.id) ? v : []));
                }}
              >
                <span className="block truncate">
                  <Ico e={icon(c.kind)} /> {c.name}
                </span>
                <span className="block text-xs text-muted">
                  {entitySubtitle(c.entity)} · {new Date(c.createdAt).toLocaleDateString("ru-RU")}
                </span>
              </button>
              <button
                type="button"
                className={c.starred ? "text-accent" : "text-muted opacity-60 hover:opacity-100"}
                onClick={() => void toggleStar(c)}
                title="Избранное не удаляется при чистке истории"
              >
                {c.starred ? "★" : "☆"}
              </button>
              <button type="button" className="text-muted opacity-0 hover:text-red-400 group-hover:opacity-100" onClick={() => void remove(c)} title="Удалить">
                ✕
              </button>
            </li>
          ))}
        </ul>
        <p className="border-t border-border p-2 text-xs text-muted">Хранятся последние 60 генераций; ★ избранное — всегда.</p>
      </aside>
      </div>

      <div className="min-w-0 space-y-4">
        {error && <p className="rounded-md border border-red-500/40 bg-red-500/10 p-2 text-sm text-red-300">{error}</p>}
        {notice && <p className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-2 text-sm text-emerald-300">{notice}</p>}

        {/* ===== Варианты ===== */}
        {variants.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {variants.map((v, i) => (
              <button
                key={v.id}
                type="button"
                onClick={() => open(v)}
                className={`rounded-md border px-3 py-1 text-sm ${current?.id === v.id ? "border-accent bg-panel-2 text-accent" : "border-border text-muted hover:text-text"}`}
              >
                {i + 1}. {v.name}
              </button>
            ))}
          </div>
        )}

        {/* ===== Результат ===== */}
        {busy === "gen" && <div className="card animate-pulse p-4 text-center text-sm text-muted">Gemini придумывает… обычно 10–40 секунд</div>}
        {current ? (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_15rem]">
            <div className={`min-w-0 space-y-2 ${busy ? "opacity-60" : ""}`}>
              {editing && (
                <div className="card space-y-3 p-4">
                  <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
                    <span className="font-display text-lg"><Ico e="✏️" /> Быстрая правка текста</span>
                    <button type="button" className="btn btn-primary ml-auto px-4" disabled={saving} onClick={() => void saveEdit()}>
                      {saving ? "Сохраняю…" : <><Ico e="💾" /> {"Сохранить"}</>}
                    </button>
                    <button type="button" className="btn" disabled={saving} onClick={stopEdit}>
                      Отмена
                    </button>
                  </div>
                  {editing.kind === "monster" && <MonsterText d={editing.draft} rows={rows} onDraft={(d) => setEditing({ kind: "monster", draft: d })} onRows={setRows} />}
                  {editing.kind === "spell" && <SpellText s={editing.spell} onChange={(s) => setEditing({ kind: "spell", spell: s })} />}
                  {editing.kind === "item" && <ItemText i={editing.item} onChange={(i) => setEditing({ kind: "item", item: i })} />}
                </div>
              )}
              {!editing && monster && <StatBlock m={monster} lang="ru" />}
              {!editing && current.entity.kind === "spell" && <SpellCard s={current.entity.spell} />}
              {!editing && current.entity.kind === "item" && <ItemCard i={current.entity.item} />}
              {!editing && draft && est && (
                <p className={`rounded-md border p-2 text-xs ${Math.abs(crGap) <= 1 ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-amber-500/40 bg-amber-500/10 text-amber-200"}`}>
                  Расчётный CR по таблице мастера ≈ <b>{crText(est.cr)}</b> (защита {crText(est.defCr)}, атака {crText(est.offCr)}, урон ≈ {Math.round(est.dpr)} за раунд) при заявленном{" "}
                  <b>{crText(draft.cr)}</b>.
                  {Math.abs(crGap) > 1 && (crGap > 0 ? " Существо сильнее заявленного — попросите «сделай слабее»." : " Существо слабее заявленного — попросите «сделай сильнее».")} Заклинания в
                  оценку не входят.
                </p>
              )}
              {!editing && draft && (draft.motivation || draft.backstory) && (
                <div className="card space-y-1 p-3 text-sm">
                  {draft.motivation && (
                    <p>
                      <b className="text-accent">Мотивация.</b> {draft.motivation}
                    </p>
                  )}
                  {draft.backstory && (
                    <p>
                      <b className="text-accent">Предыстория.</b> {draft.backstory}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Действия */}
            <div className="space-y-2">
              {draft && <ToBattle key={current.id} monsterKey={`forge:${current.id}`} disabled={!!editing} className="w-full" />}
              <button type="button" className="btn w-full" disabled={!!busy} onClick={() => void generate()} title="Ещё раз по тому же описанию и параметрам">
                <Ico e="🔄" /> Другой вариант
              </button>
              <button type="button" className={`btn w-full ${editing ? "border-accent text-accent" : ""}`} disabled={!!busy || saving} onClick={() => (editing ? stopEdit() : startEdit())} title="Править всё вручную: поля и текст способностей, без сборщика">
                {editing ? "✕ Закрыть правку" : <><Ico e="✏️" /> {"Править текст"}</>}
              </button>
              <Link
                href={current.kind === "monster" ? `/npcs/builder?ai=${current.id}` : `/ai-forge/build/${current.id}`}
                className="btn w-full"
                title="Пересобрать: статы, способности, блоки свойств — с сохранением обратно в кузницу"
              >
                <Ico e="🧩" /> В сборщик
              </Link>
              <div className="card space-y-2 p-2">
                <textarea
                  value={refine}
                  onChange={(e) => setRefine(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      doRefine();
                    }
                  }}
                  rows={2}
                  placeholder="Что изменить?"
                  className="input w-full resize-y text-sm"
                />
                <div className="flex flex-wrap gap-1">
                  {REFINE_HINTS[current.kind].map((h) => (
                    <button
                      key={h}
                      type="button"
                      disabled={!!busy}
                      className="rounded border border-border px-1.5 py-0.5 text-xs text-muted hover:border-accent hover:text-accent"
                      onClick={() => doRefine(h)}
                    >
                      {h}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn w-full text-sm" disabled={!!busy || !refine.trim()} onClick={() => doRefine()}>
                  {busy === "refine" ? "Дорабатываю…" : <><Ico e="✏️" /> {"Уточнить"}</>}
                </button>
              </div>

              {draft && (
                <>
                  <button type="button" className="btn w-full" disabled={pending} onClick={() => createNpc(draft)}>
                    {pending ? "Создаю…" : <><Ico e="🎭" /> {"Создать NPC"}</>}
                  </button>
                  <button type="button" className="btn w-full" onClick={() => void pdf(draft)}>
                    <Ico e="📄" /> PDF-лист
                  </button>
                </>
              )}
              {current.entity.kind === "item" && (
                <>
                  <button type="button" className="btn w-full" onClick={() => void toShop(current)}>
                    <Ico e="🏺" /> В магазин
                  </button>
                  <button type="button" className="btn w-full" onClick={() => void toFishing(current)}>
                    <Ico e="🎣" /> В заготовки рыбалки
                  </button>
                </>
              )}
              {heroes.length > 0 && (
                <div className="card space-y-1 p-2">
                  <select value={heroId} onChange={(e) => setHeroId(Number(e.target.value))} className="input w-full py-1 text-sm" aria-label="Герой">
                    {heroes.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}{h.online ? " · на связи" : ""}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn w-full text-sm" disabled={giving || !heroId} onClick={() => void giveToHero()} title="Отправить в приложение игрока">
                    {giving ? "…" : current.kind === "monster" ? <><Ico e="🐾" /> {"Дать зверя"}</> : current.kind === "spell" ? <><Ico e="📜" /> {"Дать свиток"}</> : <><Ico e="🎁" /> {"Дать вещь"}</>}
                  </button>
                </div>
              )}
              <button type="button" className={`btn w-full ${current.starred ? "text-accent" : ""}`} onClick={() => void toggleStar(current)}>
                {current.starred ? "★ В избранном" : "☆ В избранное"}
              </button>
              {current.prompt && <p className="whitespace-pre-line text-xs text-muted">Запрос: {current.prompt}</p>}
            </div>
          </div>
        ) : (
          busy !== "gen" && (
            <div className="card p-8 text-center text-sm text-muted">
              Опишите, что нужно, и нажмите «Выковать». У монстров бонусы атак, Сл и урон пересчитываются по правилам из характеристик и CR. Результат можно открыть в сборщике,
              сделать из него NPC, положить в магазин или в заготовки рыбалки.
            </div>
          )
        )}
      </div>
    </div>
    </>
  );
}
