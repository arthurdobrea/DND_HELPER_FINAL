/**
 * Gemini API (Google AI Studio) прямо из приложения: ключ хранится только на телефоне.
 * В Android-сборке fetch идёт нативно (CapacitorHttp), в браузере — обычным fetch (Gemini разрешает CORS).
 */
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

export class AiError extends Error {}

type Req = { apiKey: string; model: string; system: string; prompt: string; maxTokens?: number; json?: boolean };

type ApiResponse = {
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
};

const BLOCKED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"]);
// Фэнтези полно чудовищ, крови и проклятий: строгие фильтры иначе режут обычные описания
const RELAXED = ["HARM_CATEGORY_HARASSMENT", "HARM_CATEGORY_HATE_SPEECH", "HARM_CATEGORY_SEXUALLY_EXPLICIT", "HARM_CATEGORY_DANGEROUS_CONTENT"].map((category) => ({ category, threshold: "BLOCK_ONLY_HIGH" }));

export async function generate({ apiKey, model, system, prompt, maxTokens = 4000, json = true }: Req): Promise<string> {
  const key = apiKey.trim();
  if (!key) throw new AiError("Нет ключа Gemini: впишите его во вкладке «Настройки».");
  let res: Response;
  try {
    res = await fetch(`${ENDPOINT}/${encodeURIComponent(model.trim())}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: maxTokens, ...(json ? { responseMimeType: "application/json" } : {}) },
        safetySettings: RELAXED,
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new AiError("Нет связи с Gemini: проверьте интернет и попробуйте ещё раз.");
  }
  const body = (await res.json().catch(() => null)) as ApiResponse | null;
  if (!res.ok) {
    if (res.status === 400 || res.status === 403) throw new AiError("Gemini отклонил запрос: проверьте ключ в «Настройках».");
    if (res.status === 404) throw new AiError(`Модель «${model}» не найдена: поправьте название в «Настройках».`);
    if (res.status === 429) throw new AiError("Лимит запросов Gemini: подождите минуту и повторите.");
    throw new AiError(`Gemini временно недоступен (код ${res.status}).`);
  }
  if (body?.promptFeedback?.blockReason) throw new AiError("Gemini отказался отвечать на этот запрос. Переформулируйте.");
  const cand = body?.candidates?.[0];
  const text = cand?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? "").join("").trim();
  if (!text && cand?.finishReason && BLOCKED.has(cand.finishReason)) throw new AiError("Gemini отказался отвечать на этот запрос. Переформулируйте.");
  if (!text) throw new AiError("Gemini вернул пустой ответ. Попробуйте ещё раз.");
  return text;
}
