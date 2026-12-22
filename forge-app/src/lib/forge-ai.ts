/** Запросы к Gemini для Кузницы: варианты по описанию, доработка, одна способность, история NPC. */
import { generate } from "@/lib/ai/gemini";
import { COMMON, MONSTER_SYSTEM, SYSTEM, TOKENS, constraints, parseVariants } from "@/lib/ai-forge-prompts";
import { sanitizeItem, sanitizeMonster, sanitizeSpell, type AiEntity, type AiKind, type AiOptions } from "@/lib/ai-forge";
import { abilityView, sanitizeDraft, type ForgeAbility, type ForgeDraft, type Section } from "@/lib/forge";
import { crText } from "@/lib/cr";
import { MONSTER_TYPES } from "@/lib/catalog/labels";
import type { Settings } from "@/lib/store";

const modelOf = (s: Settings, q?: "fast" | "quality") => ((q ?? s.quality) === "quality" ? s.modelQuality : s.modelFast);

export function toEntity(kind: AiKind, raw: unknown, id: string): AiEntity {
  if (kind === "monster") return { kind, draft: sanitizeMonster(raw) };
  if (kind === "spell") return { kind, spell: sanitizeSpell(raw, id) };
  return { kind, item: sanitizeItem(raw, id) };
}

/** Убираем из JSON служебные поля — модели они не нужны. */
export function forModel(e: AiEntity): unknown {
  if (e.kind === "monster") {
    const { baseName: _b, ...rest } = e.draft;
    void _b;
    return { ...rest, abilities: rest.abilities.map(({ id: _i, from: _f, ...a }) => (void _i, void _f, a)) };
  }
  if (e.kind === "spell") {
    const { key: _k, haystack: _h, source: _s, sourceKey: _sk, system: _sy, effects: _e, ...rest } = e.spell;
    void [_k, _h, _s, _sk, _sy, _e];
    return rest;
  }
  const { key: _k, haystack: _h, source: _s, sourceKey: _sk, system: _sy, rarityRank: _r, priceEstimated: _p, ...rest } = e.item;
  void [_k, _h, _s, _sk, _sy, _r, _p];
  return rest;
}

const WHAT: Record<AiKind, string> = { monster: "существо", spell: "заклинание", item: "предмет" };

/** Сырые варианты по описанию и быстрым параметрам. */
export async function aiGenerate(s: Settings, kind: AiKind, prompt: string, options: Partial<AiOptions>, count: number, quality?: "fast" | "quality"): Promise<unknown[]> {
  const extra = constraints(kind, options);
  const userPrompt = [`Придумай ${WHAT[kind]}. Вариантов: ${count}.`, prompt.trim() && `Пожелания мастера: ${prompt.trim()}`, extra.length && `Обязательные условия: ${extra.join("; ")}.`]
    .filter(Boolean)
    .join("\n");
  const text = await generate({ apiKey: s.apiKey, model: modelOf(s, quality), system: SYSTEM[kind], prompt: userPrompt, maxTokens: TOKENS[kind] * count + 2000 });
  return parseVariants(text).slice(0, count);
}

/** Доработать вариант по просьбе («сделай слабее»). */
export async function aiRefine(s: Settings, e: AiEntity, instruction: string): Promise<unknown> {
  const userPrompt = `Вот текущий вариант (JSON):\n${JSON.stringify(forModel(e))}\n\nИзмени его по просьбе мастера: ${instruction}\nОстальное сохрани как есть. Верни {"variants": [один изменённый вариант]} в том же формате.`;
  const text = await generate({ apiKey: s.apiKey, model: modelOf(s), system: SYSTEM[e.kind], prompt: userPrompt, maxTokens: TOKENS[e.kind] + 2000 });
  return parseVariants(text)[0];
}

/** Одна новая способность для существа из сборщика — под его тему и CR. */
export async function aiAbility(s: Settings, d: ForgeDraft, wish: string, section: Section): Promise<ForgeAbility> {
  const have = d.abilities.map((a) => `- ${abilityView(d, a).name}`).join("\n") || "пока нет";
  const userPrompt = `Существо: ${d.name || "без имени"}, ${MONSTER_TYPES[d.type] ?? d.type}, CR ${crText(d.cr)}.
Уже есть способности:
${have}
Придумай ОДНУ новую способность в раздел «${section}» (special/action/bonus/reaction/legendary), подходящую по теме и силе.${wish.trim() ? ` Пожелание мастера: ${wish.trim()}.` : ""}
Верни {"variants": [способность]} — объект способности в формате, описанном выше (attack, save, spells или text).`;
  const text = await generate({ apiKey: s.apiKey, model: modelOf(s), system: MONSTER_SYSTEM, prompt: userPrompt, maxTokens: 2500 });
  const raw = parseVariants(text)[0] as Record<string, unknown>;
  const a = sanitizeDraft({ abilities: [{ ...raw, section: raw?.section ?? section }] }).abilities[0];
  if (!a) throw new Error("Gemini не вернул способность");
  return a;
}

/** Имя, предыстория и мотивация для NPC. */
export async function aiNpcStory(s: Settings, d: ForgeDraft, wish: string): Promise<{ name: string; backstory: string; motivation: string }> {
  const userPrompt = `Существо для NPC: ${d.name || "без имени"}, ${MONSTER_TYPES[d.type] ?? d.type}, CR ${crText(d.cr)}. Способности: ${d.abilities.map((a) => abilityView(d, a).name).join(", ") || "нет"}.
${wish.trim() ? `Пожелание мастера: ${wish.trim()}.\n` : ""}Придумай для него запоминающееся имя, предысторию (3–5 предложений, с зацепкой для приключения) и мотивацию (1–2 предложения).
Верни {"variants": [{"name": "…", "backstory": "…", "motivation": "…"}]}.`;
  const text = await generate({ apiKey: s.apiKey, model: modelOf(s), system: COMMON, prompt: userPrompt, maxTokens: 2000 });
  const r = (parseVariants(text)[0] ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => String(v ?? "").trim();
  return { name: str(r.name) || d.name, backstory: str(r.backstory), motivation: str(r.motivation) };
}

/** Проверка ключа: короткий запрос. */
export async function aiPing(s: Settings): Promise<string> {
  return generate({ apiKey: s.apiKey, model: s.modelFast, system: "Отвечай одним словом.", prompt: "Скажи «готово».", maxTokens: 200, json: false });
}
