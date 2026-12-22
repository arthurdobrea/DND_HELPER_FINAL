/** Настройки: ключ Gemini, модели, резервная копия. */
import { useRef, useState } from "react";
import { useApp } from "@/app";
import { aiPing } from "@/lib/forge-ai";
import { parseBackup, type Backup } from "@/lib/store";
import { shareFile } from "@/lib/share";
import { Field, SectionTitle } from "@/ui/kit";

export function SettingsScreen() {
  const { settings, setSettings, entries, npcs, stories, replaceAll, toast } = useApp();
  const [show, setShow] = useState(false);
  const [ping, setPing] = useState<null | "busy" | { ok: boolean; text: string }>(null);
  const file = useRef<HTMLInputElement>(null);

  async function check() {
    setPing("busy");
    try {
      const t = await aiPing(settings);
      setPing({ ok: true, text: `Gemini на связи: «${t.slice(0, 40)}»` });
    } catch (e) {
      setPing({ ok: false, text: e instanceof Error ? e.message : "Ошибка" });
    }
  }

  async function exportAll() {
    const b: Backup = { app: "dnd-forge", version: 1, exportedAt: Date.now(), entries, npcs, stories };
    await shareFile(`kuznica-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(b));
  }

  async function importFile(f: File) {
    const b = parseBackup(await f.text());
    if (!b) return toast("Это не резервная копия Кузницы");
    const mode = confirm(`В копии: ${b.entries.length} записей, ${b.npcs.length} NPC и ${(b.stories ?? []).length} историй.\nОК — добавить к текущим, Отмена — ничего не делать.`);
    if (!mode) return;
    const ids = new Set(entries.map((e) => e.id));
    const nids = new Set(npcs.map((n) => n.id));
    const sids = new Set(stories.map((x) => x.id));
    replaceAll([...b.entries.filter((e) => !ids.has(e.id)), ...entries], [...b.npcs.filter((n) => !nids.has(n.id)), ...npcs], [...(b.stories ?? []).filter((x) => !sids.has(x.id)), ...stories]);
    toast("Копия загружена");
  }

  return (
    <div className="px-4 pt-3 pb-6">
      <SectionTitle>🔑 Gemini</SectionTitle>
      <div className="card space-y-3 p-3">
        <Field label="API-ключ">
          <div className="flex gap-2">
            <input
              type={show ? "text" : "password"}
              value={settings.apiKey}
              onChange={(e) => setSettings({ ...settings, apiKey: e.target.value.trim() })}
              placeholder="AIza…"
              autoComplete="off"
              className="input font-mono text-[14px]"
            />
            <button type="button" className="btn shrink-0 px-3" onClick={() => setShow((v) => !v)} aria-label="Показать ключ">
              {show ? "🙈" : "👁"}
            </button>
          </div>
        </Field>
        <p className="text-[12px] leading-relaxed text-muted">
          Ключ создаётся бесплатно на aistudio.google.com/apikey («Create API key»). Он хранится только на этом телефоне и отправляется только в Google.
        </p>
        <button type="button" className="btn w-full" disabled={!settings.apiKey || ping === "busy"} onClick={() => void check()}>
          {ping === "busy" ? "Проверяю…" : "📡 Проверить связь"}
        </button>
        {ping && ping !== "busy" && <p className={`text-sm ${ping.ok ? "text-emerald-300" : "text-red-300"}`}>{ping.text}</p>}
      </div>

      <SectionTitle>🧠 Модели</SectionTitle>
      <div className="card space-y-3 p-3">
        <Field label="⚡ Быстро (по умолчанию)">
          <input value={settings.modelFast} onChange={(e) => setSettings({ ...settings, modelFast: e.target.value.trim() })} className="input font-mono text-[14px]" />
        </Field>
        <Field label="💎 Лучше (для боссов)">
          <input value={settings.modelQuality} onChange={(e) => setSettings({ ...settings, modelQuality: e.target.value.trim() })} className="input font-mono text-[14px]" />
        </Field>
        <p className="text-[12px] text-muted">Flash-Lite стоит доли цента за монстра; «Лучше» умнее, но примерно в 5 раз дороже. На бесплатном уровне Google обе бесплатны в пределах лимитов.</p>
      </div>

      <SectionTitle>🌍 Мир кампании</SectionTitle>
      <div className="card space-y-2 p-3">
        <textarea
          value={settings.world}
          onChange={(e) => setSettings({ ...settings, world: e.target.value })}
          rows={5}
          placeholder="Пара абзацев о вашем сеттинге: страны, боги, тон, запреты. Будет подмешиваться ко всем историям, чтобы персонажи вписывались в ваш мир."
          className="input resize-none leading-snug"
        />
        <p className="text-[12px] text-muted">Используется только во вкладке «Истории». Оставьте пустым — Gemini будет писать в классическом фэнтези.</p>
      </div>

      <SectionTitle>💾 Резервная копия</SectionTitle>
      <div className="card space-y-2 p-3">
        <p className="text-[13px] text-muted">
          В приложении: {entries.length} записей, {npcs.length} NPC, {stories.length} историй. Всё хранится на телефоне — сохраняйте копию, чтобы не потерять при переустановке.
        </p>
        <button type="button" className="btn w-full" onClick={() => void exportAll()}>
          📤 Сохранить копию (JSON)
        </button>
        <button type="button" className="btn w-full" onClick={() => file.current?.click()}>
          📥 Загрузить копию
        </button>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && void importFile(e.target.files[0])} />
      </div>

      <p className="mt-6 text-center text-[12px] text-muted">Кузница D&D · 1.0</p>
    </div>
  );
}
