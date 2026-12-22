/** Истории: структура разделов, запросы к Gemini (вопросы, написание, переписывание раздела, доработка). */
import { generate } from "@/lib/ai/gemini";
import { parseVariants } from "@/lib/ai-forge-prompts";
import type { Settings, Story, StoryForm, StoryKind, StorySection } from "@/lib/store";

export const KIND_LABEL: Record<StoryKind, string> = { hero: "Герой", npc: "NPC", villain: "Злодей", deity: "Божество" };
export const KIND_ICON: Record<StoryKind, string> = { hero: "🦸", npc: "🎭", villain: "😈", deity: "✨" };
export const TONES = ["Мрачный", "Героический", "Трагичный", "С юмором", "Мистический"];
export const TRAITS = ["циничный", "добрый", "вспыльчивый", "скрытный", "амбициозный", "трусливый", "набожный", "азартный", "мстительный", "романтик", "параноик", "честный", "жадный", "саркастичный", "упрямый", "одинокий"];
export const LENGTH_LABEL = { short: "Кратко", normal: "Обычно", long: "Подробно" } as const;

type SectionDef = { id: string; title: string; hint: string };

const PERSON: SectionDef[] = [
  { id: "summary", title: "Кратко", hint: "2–3 предложения: кто это и чем запоминается" },
  { id: "appearance", title: "Внешность и манера речи", hint: "облик, одежда, жесты, голос, 1–2 характерные фразы в кавычках" },
  { id: "backstory", title: "Предыстория", hint: "по главам; каждая абзацем, начинающимся с «**Название главы.**»; конкретные места, люди, события и выбор героя" },
  { id: "traits", title: "Черты характера", hint: "2 коротких пункта в формате черт 5e, строки со знаком «- »" },
  { id: "ideals", title: "Идеалы", hint: "1–2 пункта, строки со знаком «- »" },
  { id: "bonds", title: "Привязанности", hint: "1–3 пункта: люди, места, вещи, строки со знаком «- »" },
  { id: "flaws", title: "Слабости и изъяны", hint: "1–3 пункта; слабости должны вытекать из прошлого, строки со знаком «- »" },
  { id: "secret", title: "Секрет", hint: "то, что скрывается и чего боятся; 2–4 предложения" },
  { id: "hooks", title: "Зацепки для мастера", hint: "3–5 пунктов «- »: как вплести персонажа в сюжет, что с ним можно сделать за столом" },
  { id: "relations", title: "Отношения", hint: "3–4 важных человека или организации, строки со знаком «- » (имя — суть связи)" },
];
const VILLAIN: SectionDef[] = [
  { id: "summary", title: "Кратко", hint: "2–3 предложения: кто это и чем опасен" },
  { id: "appearance", title: "Внешность и манера речи", hint: "облик, жесты, голос, 1–2 характерные фразы в кавычках" },
  { id: "backstory", title: "Предыстория", hint: "по главам, каждая абзацем «**Название главы.** …»; как человек стал злодеем, с конкретными событиями" },
  { id: "motivation", title: "Цель и мотивация", hint: "чего он хочет на самом деле и почему считает себя правым" },
  { id: "methods", title: "Методы и ресурсы", hint: "как действует, чем располагает, строки со знаком «- »" },
  { id: "flaws", title: "Слабости и уязвимости", hint: "что можно использовать против него, строки со знаком «- »" },
  { id: "secret", title: "Секрет", hint: "то, чего не знают даже его люди" },
  { id: "hooks", title: "Как ввести в сюжет", hint: "3–5 пунктов «- »: ступени знакомства героев со злодеем, провокации, финальная встреча" },
  { id: "relations", title: "Приспешники и связи", hint: "3–4 пункта «- »: имя — роль" },
];
const DEITY: SectionDef[] = [
  { id: "summary", title: "Кратко", hint: "2–3 предложения: кто это и во что верят" },
  { id: "domain", title: "Домены и символы", hint: "сферы влияния, символ, любимые дары, строки со знаком «- »" },
  { id: "appearance", title: "Облик и проявления", hint: "как божество являет себя смертным, знаки присутствия" },
  { id: "backstory", title: "Миф и предание", hint: "по главам, каждая абзацем «**Название главы.** …»" },
  { id: "dogma", title: "Заповеди и учение", hint: "3–5 пунктов «- »" },
  { id: "rites", title: "Обряды и культ", hint: "как поклоняются, жрецы, праздники, строки со знаком «- »" },
  { id: "flaws", title: "Враги и слабости", hint: "соперники, ереси, что ограничивает божество" },
  { id: "secret", title: "Тайна", hint: "что скрыто от верующих" },
  { id: "hooks", title: "Зацепки для мастера", hint: "3–5 пунктов «- »: как божество вмешивается в игру" },
];
export const SECTIONS: Record<StoryKind, SectionDef[]> = { hero: PERSON, npc: PERSON, villain: VILLAIN, deity: DEITY };

const SYSTEM = `Ты — опытный рассказчик и редактор для D&D 5e и помогаешь мастеру придумывать персонажей.
Пиши по-русски, литературно, но по делу: конкретные имена, места, события и поступки вместо общих слов и штампов («тёмное прошлое», «избранный»).
Психика, сильные и слабые стороны должны объясняться прошлым: поступки в предыстории ведут к чертам, слабости вырастают из ран. Не противоречь тому, что написал мастер.
Не выдумывай игровую механику и числа. Отвечай ТОЛЬКО JSON без пояснений.`;

const LEN_RULE: Record<StoryForm["length"], string> = {
  short: "Объём: сжато. Предыстория — 2 коротких главы, остальные разделы 1–3 предложения или пункта.",
  normal: "Объём: средний. Предыстория — 3–4 главы по 3–4 предложения, остальные разделы 2–4 предложения или пункта.",
  long: "Объём: подробно. Предыстория — 5–6 глав по 4–6 предложений, остальные разделы развёрнутые, с деталями.",
};
const TOKENS: Record<StoryForm["length"], number> = { short: 4500, normal: 6500, long: 10000 };

const modelOf = (s: Settings) => (s.quality === "quality" ? s.modelQuality : s.modelFast);
const str = (v: unknown, max = 8000) => String(v ?? "").replace(/\\n/g, "\n").trim().slice(0, max);

/** Анкета мастера в виде текста для запроса (пустые поля пропускаются). */
export function formText(f: StoryForm): string {
  const line = (k: string, v: string) => (v.trim() ? `${k}: ${v.trim()}` : "");
  return [
    `Тип: ${KIND_LABEL[f.kind]}`,
    line("Имя", f.name),
    line("Раса или вид", f.race),
    line("Класс или роль", f.cls),
    line("Возраст", f.age),
    line("Психика и характер", f.psyche),
    f.traits.length ? `Черты: ${f.traits.join(", ")}` : "",
    line("Сильные стороны", f.strengths),
    line("Слабые стороны", f.weaknesses),
    line("Тайна", f.secret),
    line("Мотивация", f.motivation),
    line("Связи", f.ties),
    line("Тон истории", f.tone),
  ]
    .filter(Boolean)
    .join("\n");
}
export const formIsEmpty = (f: StoryForm) => !f.name.trim() && !f.psyche.trim() && !f.traits.length && !f.strengths.trim() && !f.weaknesses.trim() && !f.race.trim() && !f.cls.trim() && !f.secret.trim() && !f.motivation.trim() && !f.ties.trim();

const world = (s: Settings) => (s.world.trim() ? `\nМир кампании (учитывай имена, места, богов и тон мира): ${s.world.trim()}` : "");

function format(kind: StoryKind): string {
  const defs = SECTIONS[kind];
  return `Формат ответа: {"name": "имя персонажа (если мастер не задал — придумай запоминающееся)", "tagline": "одна фирменная фраза или эпиграф", "sections": [ ${defs.map((d) => `{"id": "${d.id}", "title": "${d.title}", "body": "…"}`).join(", ")} ]}
Разделы — строго в этом порядке и с этими id. Текст раздела (body) — обычный текст: абзацы через пустую строку, списки строками «- », выделение **жирным** только для названий глав и имён.
Что писать в разделах:
${defs.map((d) => `- ${d.title}: ${d.hint}`).join("\n")}`;
}

function parseSections(kind: StoryKind, raw: Record<string, unknown>): StorySection[] {
  const list = Array.isArray(raw.sections) ? (raw.sections as Record<string, unknown>[]) : [];
  const defs = SECTIONS[kind];
  const out: StorySection[] = [];
  for (const d of defs) {
    const hit = list.find((x) => str(x.id) === d.id) ?? list.find((x) => str(x.title).toLowerCase() === d.title.toLowerCase());
    const body = str(hit?.body);
    if (body) out.push({ id: d.id, title: d.title, body });
  }
  return out;
}

function parseStory(kind: StoryKind, text: string, fallbackName: string): { name: string; tagline: string; sections: StorySection[] } {
  const raw = (parseVariants(text)[0] ?? {}) as Record<string, unknown>;
  const sections = parseSections(kind, raw);
  if (!sections.length) throw new Error("Gemini вернул историю без разделов. Попробуйте ещё раз.");
  return { name: str(raw.name, 120) || fallbackName, tagline: str(raw.tagline, 400), sections };
}

/** Уточняющие вопросы по анкете: 5–7 коротких, на то, чего не хватает. */
export async function storyQuestions(s: Settings, f: StoryForm): Promise<string[]> {
  const prompt = `Вот анкета персонажа от мастера:\n${formText(f)}${world(s)}\n\nЗадай мастеру 5–7 коротких точных вопросов, ответы на которые сильнее всего улучшат историю: о том, чего в анкете не хватает или что противоречиво (переломное событие, главный страх, кто или что дорого, чего персонаж стыдится, чем зарабатывает, как относится к власти и богам). Каждый вопрос — одно предложение, без нумерации, не повторяй уже заполненное.\nФормат: {"questions": ["…", "…"]}`;
  const text = await generate({ apiKey: s.apiKey, model: modelOf(s), system: SYSTEM, prompt, maxTokens: 2500 });
  const raw = (parseVariants(text)[0] ?? {}) as Record<string, unknown>;
  const qs = (Array.isArray(raw.questions) ? raw.questions : []).map((q) => str(q, 300)).filter(Boolean).slice(0, 7);
  if (!qs.length) throw new Error("Gemini не задал вопросов. Попробуйте ещё раз.");
  return qs;
}

/** Написать историю целиком. */
export async function storyWrite(s: Settings, f: StoryForm, qa: { q: string; a: string }[]): Promise<{ name: string; tagline: string; sections: StorySection[] }> {
  const answers = qa.filter((x) => x.a.trim()).map((x) => `В: ${x.q}\nО: ${x.a.trim()}`).join("\n");
  const prompt = `Напиши историю персонажа по анкете мастера. Всё, что мастер указал, сохрани; недостающее придумай сам, чтобы персонаж был цельным.\n\n${formText(f)}${answers ? `\n\nОтветы мастера на уточняющие вопросы:\n${answers}` : ""}${world(s)}\n\n${LEN_RULE[f.length]}\n\n${format(f.kind)}`;
  const text = await generate({ apiKey: s.apiKey, model: modelOf(s), system: SYSTEM, prompt, maxTokens: TOKENS[f.length] });
  return parseStory(f.kind, text, f.name.trim());
}

const storyJson = (st: Story) => JSON.stringify({ name: st.name, tagline: st.tagline, sections: st.sections.map(({ id, title, body }) => ({ id, title, body })) });

/** Переписать всю историю по просьбе («мрачнее», «добавь врага»). */
export async function storyRefine(s: Settings, st: Story, instruction: string): Promise<{ name: string; tagline: string; sections: StorySection[] }> {
  const prompt = `Вот история персонажа (JSON):\n${storyJson(st)}\n\nИзмени её по просьбе мастера: ${instruction}\nВсё, что просьбы не касается, сохрани близко к тексту. Разделы остаются те же.${world(s)}\n\n${LEN_RULE[st.form.length]}\n\n${format(st.kind)}`;
  const text = await generate({ apiKey: s.apiKey, model: modelOf(s), system: SYSTEM, prompt, maxTokens: TOKENS[st.form.length] });
  return parseStory(st.kind, text, st.name);
}

/** Переписать один раздел, не трогая остальные. */
export async function storySection(s: Settings, st: Story, sectionId: string, wish: string): Promise<string> {
  const def = SECTIONS[st.kind].find((d) => d.id === sectionId);
  const cur = st.sections.find((x) => x.id === sectionId);
  const prompt = `Вот история персонажа (JSON):\n${storyJson(st)}\n\nПерепиши ТОЛЬКО раздел «${cur?.title ?? def?.title}» (${def?.hint ?? ""}). Новый текст должен согласоваться с остальными разделами.${wish.trim() ? ` Пожелание мастера: ${wish.trim()}.` : " Сделай заметно иной вариант."}${world(s)}\n\n${LEN_RULE[st.form.length]}\nФормат: {"body": "текст раздела"}`;
  const text = await generate({ apiKey: s.apiKey, model: modelOf(s), system: SYSTEM, prompt, maxTokens: 3500 });
  const body = str(((parseVariants(text)[0] ?? {}) as Record<string, unknown>).body);
  if (!body) throw new Error("Gemini вернул пустой раздел. Попробуйте ещё раз.");
  return body;
}

export const blankForm = (kind: StoryKind = "hero"): StoryForm => ({ kind, name: "", race: "", cls: "", age: "", psyche: "", traits: [], strengths: "", weaknesses: "", secret: "", motivation: "", ties: "", tone: "", length: "normal" });

/** Текст истории для «Поделиться». */
export function storyToText(st: Story): string {
  const clean = (t: string) => t.replace(/\*\*([^*]+)\*\*/g, "$1");
  return [st.name, st.tagline && `«${st.tagline.replace(/^[«"]|[»"]$/g, "")}»`, `${KIND_LABEL[st.kind]}`, ...st.sections.map((x) => `\n${x.title.toUpperCase()}\n${clean(x.body)}`)].filter(Boolean).join("\n");
}
