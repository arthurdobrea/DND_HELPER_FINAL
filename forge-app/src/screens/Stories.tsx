/** Истории: анкета персонажа → Gemini → история по разделам с правкой, переписыванием, NPC и PDF. */
import { useMemo, useState, type ReactNode } from "react";
import { useApp } from "@/app";
import { blankDraft } from "@/lib/forge";
import { KIND_ICON, KIND_LABEL, LENGTH_LABEL, TONES, TRAITS, blankForm, formIsEmpty, storyQuestions, storyRefine, storySection, storyToText, storyWrite } from "@/lib/story-ai";
import { sharePdf, shareText } from "@/lib/share";
import { storyToPdf } from "@/lib/story-pdf";
import type { Story, StoryForm, StoryKind } from "@/lib/store";
import { Chip, Empty, Field, Segmented, Sheet } from "@/ui/kit";

const FORM_KEY = "dnd-forge:story-form:v1";
const loadForm = (): StoryForm => {
  try {
    return { ...blankForm(), ...(JSON.parse(localStorage.getItem(FORM_KEY) ?? "{}") as Partial<StoryForm>) };
  } catch {
    return blankForm();
  }
};
const saveForm = (f: StoryForm) => {
  try {
    localStorage.setItem(FORM_KEY, JSON.stringify(f));
  } catch {
    /* хранилище недоступно */
  }
};

const bold = (t: string): ReactNode[] =>
  t.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") && p.endsWith("**") ? <strong key={i} className="text-accent">{p.slice(2, -2)}</strong> : p));

function Body({ text }: { text: string }) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return (
    <div className="space-y-1.5 text-[15px] leading-relaxed">
      {lines.map((l, i) =>
        /^[-•]\s+/.test(l) ? (
          <div key={i} className="flex gap-2">
            <span className="text-accent">•</span>
            <span>{bold(l.replace(/^[-•]\s+/, ""))}</span>
          </div>
        ) : (
          <p key={i}>{bold(l)}</p>
        ),
      )}
    </div>
  );
}

export function StoriesScreen() {
  const { stories, openStoryId, openStory } = useApp();
  const [composing, setComposing] = useState(false);
  const [seed, setSeed] = useState<StoryForm | null>(null);
  const open = stories.find((s) => s.id === openStoryId) ?? null;

  if (open)
    return (
      <StoryView
        key={open.id}
        story={open}
        onBack={() => openStory(null)}
        onEditForm={(f) => {
          setSeed(f);
          openStory(null);
          setComposing(true);
        }}
      />
    );
  if (composing)
    return (
      <Compose
        seed={seed}
        onCancel={() => setComposing(false)}
        onDone={(id) => {
          setComposing(false);
          openStory(id);
        }}
      />
    );
  return (
    <StoryList
      onNew={() => {
        setSeed(null);
        setComposing(true);
      }}
    />
  );
}

// ---------- Список ----------

function StoryList({ onNew }: { onNew: () => void }) {
  const { stories, openStory } = useApp();
  const [q, setQ] = useState("");
  const [star, setStar] = useState(false);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return stories.filter((x) => (!star || x.starred) && (!s || x.name.toLowerCase().includes(s) || x.tagline.toLowerCase().includes(s)));
  }, [stories, q, star]);
  return (
    <div className="px-4 pt-3">
      <button type="button" className="btn btn-primary w-full" onClick={onNew}>
        ＋ Новая история
      </button>
      {stories.length > 0 && (
        <div className="mt-3 flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Поиск по имени" className="input" />
          <Chip on={star} onClick={() => setStar((v) => !v)}>
            ★
          </Chip>
        </div>
      )}
      {list.length === 0 ? (
        <Empty
          icon="📖"
          title={stories.length ? "Ничего не нашлось" : "Историй пока нет"}
          text={stories.length ? "Попробуйте другой запрос." : "Опишите характер героя, NPC, злодея или божества — Gemini напишет предысторию, черты, секрет и зацепки для сюжета."}
        />
      ) : (
        <div className="mt-3 space-y-1.5 pb-4">
          {list.map((s) => (
            <button key={s.id} type="button" className="flex w-full items-center gap-3 rounded-2xl border border-border bg-panel px-3 py-2.5 text-left active:bg-panel-2" onClick={() => openStory(s.id)}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-panel-2 text-xl">{KIND_ICON[s.kind]}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{s.name || "Без имени"}</span>
                <span className="block truncate text-[12px] text-muted">{s.tagline || s.sections[0]?.body.replace(/\*\*/g, "") || KIND_LABEL[s.kind]}</span>
              </span>
              {s.starred && <span className="text-accent">★</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Анкета ----------

function Compose({ seed, onCancel, onDone }: { seed: StoryForm | null; onCancel: () => void; onDone: (id: string) => void }) {
  const { settings, setSettings, addStory } = useApp();
  const [f, setF] = useState<StoryForm>(() => seed ?? loadForm());
  const [custom, setCustom] = useState("");
  const [qs, setQs] = useState<{ q: string; a: string }[] | null>(null);
  const [busy, setBusy] = useState<null | "ask" | "write">(null);
  const [error, setError] = useState<string | null>(null);

  const set = (p: Partial<StoryForm>) =>
    setF((cur) => {
      const next = { ...cur, ...p };
      saveForm(next);
      return next;
    });
  const traitList = [...TRAITS, ...f.traits.filter((t) => !TRAITS.includes(t))];
  const toggleTrait = (t: string) => set({ traits: f.traits.includes(t) ? f.traits.filter((x) => x !== t) : [...f.traits, t] });
  const addCustom = () => {
    const t = custom.trim().toLowerCase();
    if (t && !f.traits.includes(t)) set({ traits: [...f.traits, t] });
    setCustom("");
  };

  function guard(): boolean {
    if (!settings.apiKey) {
      setError("Сначала впишите ключ Gemini: «Ещё» → «Настройки».");
      return false;
    }
    if (formIsEmpty(f)) {
      setError("Опишите хотя бы пару черт: психику, имя, черты или слабости.");
      return false;
    }
    setError(null);
    return true;
  }

  async function ask() {
    if (!guard()) return;
    setBusy("ask");
    try {
      const list = await storyQuestions(settings, f);
      setQs(list.map((q) => ({ q, a: "" })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось получить вопросы");
    } finally {
      setBusy(null);
    }
  }

  async function write(qa: { q: string; a: string }[]) {
    if (!guard()) return;
    setBusy("write");
    try {
      const r = await storyWrite(settings, f, qa);
      const st = addStory({ name: r.name, tagline: r.tagline, kind: f.kind, form: f, sections: r.sections, qa: qa.filter((x) => x.a.trim()) });
      onDone(st.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось написать историю");
    } finally {
      setBusy(null);
    }
  }

  const area = (key: "psyche" | "strengths" | "weaknesses" | "secret" | "motivation" | "ties", ph: string, rows = 3) => (
    <textarea value={f[key]} onChange={(e) => set({ [key]: e.target.value })} rows={rows} placeholder={ph} className="input resize-none leading-snug" />
  );

  if (qs)
    return (
      <div className="px-4 pt-3 pb-40">
        <button type="button" className="btn btn-ghost px-1 text-muted" onClick={() => setQs(null)}>
          ← К анкете
        </button>
        <p className="mt-1 mb-3 text-[13px] text-muted">Gemini уточняет детали. Отвечайте коротко; пустые ответы он придумает сам.</p>
        <div className="space-y-3">
          {qs.map((x, i) => (
            <Field key={i} label={`${i + 1}. ${x.q}`}>
              <textarea value={x.a} rows={2} onChange={(e) => setQs((l) => l!.map((y, j) => (j === i ? { ...y, a: e.target.value } : y)))} className="input resize-none leading-snug" />
            </Field>
          ))}
        </div>
        {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
        <Bar>
          <button type="button" className="btn btn-primary w-full" disabled={busy !== null} onClick={() => void write(qs)}>
            {busy === "write" ? "⏳ Пишу историю…" : "✍️ Написать с ответами"}
          </button>
        </Bar>
      </div>
    );

  return (
    <div className="px-4 pt-3 pb-44">
      <div className="mb-3 flex items-center gap-2">
        <button type="button" className="btn btn-ghost px-1 text-muted" onClick={onCancel}>
          ← Истории
        </button>
        <button type="button" className="btn btn-ghost ml-auto px-2 text-[13px] text-muted" onClick={() => setF(blankForm(f.kind))}>
          Очистить
        </button>
      </div>
      <Segmented<StoryKind>
        value={f.kind}
        onChange={(kind) => set({ kind })}
        options={(["hero", "npc", "villain", "deity"] as const).map((k) => ({ id: k, label: `${KIND_ICON[k]} ${KIND_LABEL[k]}` }))}
        small
      />

      <Block title="Основа">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Имя">
            <input value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="придумаю сам" className="input" />
          </Field>
          <Field label={f.kind === "deity" ? "Сущность" : "Раса или вид"}>
            <input value={f.race} onChange={(e) => set({ race: e.target.value })} placeholder={f.kind === "deity" ? "богиня, дух…" : "полуэльф"} className="input" />
          </Field>
          <Field label={f.kind === "deity" ? "Сфера" : "Класс или роль"}>
            <input value={f.cls} onChange={(e) => set({ cls: e.target.value })} placeholder={f.kind === "deity" ? "море, смерть…" : "плут, трактирщик"} className="input" />
          </Field>
          <Field label="Возраст">
            <input value={f.age} onChange={(e) => set({ age: e.target.value })} placeholder="34 года" className="input" />
          </Field>
        </div>
      </Block>

      <Block title="🧠 Психика и характер">
        {area("psyche", "Как он думает и чувствует: чего боится, чего хочет, как реагирует на давление, что скрывает от других…", 4)}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {traitList.map((t) => (
            <Chip key={t} on={f.traits.includes(t)} onClick={() => toggleTrait(t)}>
              {t}
            </Chip>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCustom()} placeholder="своя черта" className="input py-2 text-[14px]" />
          <button type="button" className="btn shrink-0 px-4" onClick={addCustom} aria-label="Добавить черту">
            ＋
          </button>
        </div>
      </Block>

      <Block title="💪 Сильные и ⚠️ слабые стороны">
        <div className="space-y-2">
          {area("strengths", "Сильные: что он умеет и чем гордится", 2)}
          {area("weaknesses", "Слабые: пороки, страхи, раны, зависимости", 2)}
        </div>
      </Block>

      <Block title="🗝️ Секрет, мотивация, связи" hint="Что оставите пустым — Gemini придумает сам">
        <div className="space-y-2">
          {area("secret", "Тайна, которую он скрывает", 2)}
          {area("motivation", "Чего он добивается", 2)}
          {area("ties", "Кто и что ему дорого, враги, долги", 2)}
        </div>
      </Block>

      <Block title="🎬 Тон и объём">
        <div className="flex flex-wrap gap-1.5">
          {TONES.map((t) => (
            <Chip key={t} on={f.tone === t} onClick={() => set({ tone: f.tone === t ? "" : t })}>
              {t}
            </Chip>
          ))}
        </div>
        <div className="mt-2 space-y-2">
          <Segmented small value={f.length} onChange={(length) => set({ length })} options={(Object.keys(LENGTH_LABEL) as StoryForm["length"][]).map((k) => ({ id: k, label: LENGTH_LABEL[k] }))} />
          <Segmented small value={settings.quality} onChange={(quality) => setSettings({ ...settings, quality })} options={[{ id: "fast" as const, label: "⚡ Быстро" }, { id: "quality" as const, label: "💎 Лучше" }]} />
        </div>
      </Block>

      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
      <Bar>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn" disabled={busy !== null} onClick={() => void ask()}>
            {busy === "ask" ? "⏳ Думаю…" : "❓ Спроси меня"}
          </button>
          <button type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => void write([])}>
            {busy === "write" ? "⏳ Пишу…" : "✍️ Написать"}
          </button>
        </div>
      </Bar>
    </div>
  );
}

function Block({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="card mt-3 p-3">
      <h3 className="h-display mb-2 text-xl text-accent">{title}</h3>
      {children}
      {hint && <p className="mt-2 text-[12px] text-muted">{hint}</p>}
    </section>
  );
}

/** Панель с кнопками над нижним меню. */
function Bar({ children }: { children: ReactNode }) {
  return <div className="fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 border-t border-border bg-panel/95 px-4 py-2.5 backdrop-blur"><div className="mx-auto max-w-xl">{children}</div></div>;
}

// ---------- Готовая история ----------

const REFINE = ["мрачнее", "светлее", "короче", "подробнее", "больше диалога и фраз", "добавь личного врага", "добавь любовную линию", "сделай секрет страшнее"];

function StoryView({ story, onBack, onEditForm }: { story: Story; onBack: () => void; onEditForm: (f: StoryForm) => void }) {
  const { settings, updateStory, removeStory, toast } = useApp();
  const [busy, setBusy] = useState<null | "refine" | "pdf" | string>(null);
  const [error, setError] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [regen, setRegen] = useState<{ id: string; wish: string } | null>(null);
  const [refine, setRefine] = useState("");
  const [npcOpen, setNpcOpen] = useState(false);

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : "Ошибка Gemini");
  const setSection = (id: string, body: string) => updateStory(story.id, { sections: story.sections.map((s) => (s.id === id ? { ...s, body } : s)) });

  async function doRegen() {
    if (!regen) return;
    const { id, wish } = regen;
    setRegen(null);
    setError(null);
    setBusy(id);
    try {
      setSection(id, await storySection(settings, story, id, wish));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  async function doRefine(text = refine) {
    if (!text.trim()) return;
    setError(null);
    setBusy("refine");
    try {
      const r = await storyRefine(settings, story, text);
      updateStory(story.id, { name: r.name, tagline: r.tagline, sections: r.sections });
      setRefine("");
      toast("История обновлена");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  async function share() {
    const r = await shareText(story.name, storyToText(story)).catch(() => null);
    if (r === "copied") toast("Текст скопирован");
  }

  async function pdf() {
    setBusy("pdf");
    setError(null);
    try {
      await sharePdf(`${story.name.replace(/[^\p{L}\p{N}]+/gu, "-") || "istoriya"}.pdf`, await storyToPdf(story));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  const b = "btn px-2 text-[14px]";
  return (
    <div className="px-4 pt-3 pb-6">
      <div className="flex items-center gap-2">
        <button type="button" className="btn btn-ghost px-1 text-muted" onClick={onBack}>
          ← Истории
        </button>
        <span className="chip ml-auto">
          {KIND_ICON[story.kind]} {KIND_LABEL[story.kind]}
        </span>
      </div>

      <input
        defaultValue={story.name}
        onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== story.name && updateStory(story.id, { name: e.target.value.trim() })}
        className="h-display mt-2 w-full bg-transparent text-[34px] leading-tight text-accent outline-none"
        aria-label="Имя"
      />
      <textarea
        defaultValue={story.tagline}
        rows={2}
        onBlur={(e) => e.target.value.trim() !== story.tagline && updateStory(story.id, { tagline: e.target.value.trim() })}
        placeholder="Фирменная фраза"
        className="w-full resize-none bg-transparent text-[15px] text-muted italic outline-none"
        aria-label="Фирменная фраза"
      />

      <div className="mt-2 space-y-3">
        {story.sections.map((sec) => (
          <section key={sec.id} className="card p-3">
            <div className="mb-1.5 flex items-center gap-1">
              <h3 className="h-display min-w-0 flex-1 truncate text-xl text-accent">{sec.title}</h3>
              <button type="button" className="h-9 w-9 rounded-full text-lg text-muted active:bg-panel-2" disabled={busy !== null} aria-label="Править" onClick={() => { setEditId(sec.id); setDraft(sec.body); }}>
                ✎
              </button>
              <button type="button" className="h-9 w-9 rounded-full text-lg text-muted active:bg-panel-2 disabled:opacity-40" disabled={busy !== null} aria-label="Переписать раздел" onClick={() => setRegen({ id: sec.id, wish: "" })}>
                {busy === sec.id ? "⏳" : "↻"}
              </button>
            </div>
            {editId === sec.id ? (
              <div className="space-y-2">
                <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={Math.min(16, draft.split("\n").length + 3)} className="input resize-y leading-snug" />
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className="btn" onClick={() => setEditId(null)}>
                    Отмена
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => { setSection(sec.id, draft.trim()); setEditId(null); toast("Сохранено"); }}>
                    💾 Сохранить
                  </button>
                </div>
              </div>
            ) : (
              <Body text={sec.body} />
            )}
          </section>
        ))}
      </div>

      <section className="card mt-4 p-3">
        <h3 className="h-display mb-2 text-xl text-accent">✨ Доработать историю</h3>
        <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-2">
          {REFINE.map((r) => (
            <Chip key={r} onClick={() => !busy && void doRefine(r)}>
              {r}
            </Chip>
          ))}
        </div>
        <div className="flex gap-2">
          <input value={refine} onChange={(e) => setRefine(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void doRefine()} placeholder="Своё пожелание" className="input" />
          <button type="button" className="btn btn-primary shrink-0 px-4" disabled={busy !== null || !refine.trim()} onClick={() => void doRefine()}>
            {busy === "refine" ? "⏳" : "→"}
          </button>
        </div>
        {busy === "refine" && <p className="mt-2 text-[13px] text-muted">Переписываю всю историю…</p>}
      </section>
      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" className={`${b} btn-primary`} onClick={() => setNpcOpen(true)}>
          🎭 В NPC
        </button>
        <button type="button" className={b} onClick={() => void share()}>
          📤 Поделиться
        </button>
        <button type="button" className={b} disabled={busy !== null} onClick={() => void pdf()}>
          {busy === "pdf" ? "⏳ PDF…" : "📄 PDF"}
        </button>
        <button type="button" className={`${b} ${story.starred ? "text-accent" : ""}`} onClick={() => updateStory(story.id, { starred: !story.starred })}>
          {story.starred ? "★ В избранном" : "☆ В избранное"}
        </button>
        <button type="button" className={b} onClick={() => onEditForm(story.form)}>
          📝 К анкете
        </button>
        <button
          type="button"
          className={`${b} btn-danger`}
          onClick={() => {
            if (!confirm(`Удалить историю «${story.name}»?`)) return;
            removeStory(story.id);
            onBack();
          }}
        >
          🗑 Удалить
        </button>
      </div>

      {regen && (
        <Sheet
          open
          onClose={() => setRegen(null)}
          title={`↻ ${story.sections.find((s) => s.id === regen.id)?.title ?? "Раздел"}`}
          footer={
            <button type="button" className="btn btn-primary w-full" onClick={() => void doRegen()}>
              ↻ Переписать раздел
            </button>
          }
        >
          <div className="space-y-2 pt-1">
            <p className="text-[13px] text-muted">Остальные разделы не изменятся. Можно ничего не писать — получится другой вариант.</p>
            <textarea value={regen.wish} onChange={(e) => setRegen({ ...regen, wish: e.target.value })} rows={3} placeholder="Пожелание: например, «добавь потерю близкого» или «короче»" className="input resize-none" />
          </div>
        </Sheet>
      )}
      {npcOpen && <ToNpc story={story} onClose={() => setNpcOpen(false)} />}
    </div>
  );
}

// ---------- В NPC ----------

function ToNpc({ story, onClose }: { story: Story; onClose: () => void }) {
  const { npcs, saveNpc, openNpc, setTab, toast } = useApp();
  const part = (id: string) => story.sections.find((s) => s.id === id)?.body ?? "";
  const backstory = [part("summary"), part("appearance") && `**Внешность и речь.** ${part("appearance").replace(/\n+/g, " ")}`, part("backstory")].filter(Boolean).join("\n\n");
  const motivation = part("motivation") || story.form.motivation.trim() || part("ideals") || part("summary");
  const masterNotes = [part("secret") && `**Секрет.**\n${part("secret")}`, part("hooks") && `**Зацепки.**\n${part("hooks")}`].filter(Boolean).join("\n\n");

  const go = (npcId?: string) => {
    const old = npcId ? npcs.find((n) => n.id === npcId) : undefined;
    const draft = old ? { ...old.draft, name: old.draft.name || story.name, backstory, motivation } : { ...blankDraft(), name: story.name, backstory, motivation };
    const npc = saveNpc({ id: old?.id, draft, notes: old ? [old.notes, masterNotes].filter(Boolean).join("\n\n") : masterNotes });
    openNpc(npc.id);
    setTab("npc");
    toast(old ? "NPC дополнен" : "NPC создан");
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title="🎭 В NPC">
      <div className="space-y-2 pt-1 pb-2">
        <p className="text-[13px] text-muted">В NPC попадут предыстория, внешность и мотивация; секрет и зацепки лягут в заметки мастера.</p>
        <button type="button" className="btn btn-primary w-full" onClick={() => go()}>
          ＋ Создать нового NPC
        </button>
        {npcs.length > 0 && <div className="label pt-2">или дополнить существующего</div>}
        {npcs.map((n) => (
          <button key={n.id} type="button" className="btn w-full justify-start" onClick={() => go(n.id)}>
            🎭 {n.draft.name || "Без имени"}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
