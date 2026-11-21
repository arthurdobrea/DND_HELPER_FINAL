/**
 * Защита правок мастера от перезаписи листом игрока.
 * Приложение игрока присылает лист раз в несколько секунд. Если мастер только что снял герою хиты, а телефон ещё не забрал
 * новый лист, его следующий PUT вернул бы старые хиты. Поэтому помним, какие поля листа мастер менял и когда, и когда
 * игрок последний раз забирал лист (GET). Поле, изменённое мастером позже последнего GET, из присланного игроком не берём:
 * игрок получит значение мастера при следующем опросе и дальше пришлёт уже его. Хранится в памяти процесса.
 */
type Edits = Map<string, number>;
const g = globalThis as unknown as { __dndMasterEdits?: Map<number, Edits>; __dndPulled?: Map<number, number> };
const edits = (g.__dndMasterEdits ??= new Map<number, Edits>());
const pulled = (g.__dndPulled ??= new Map<number, number>());

/** Поля верхнего уровня, которые отличаются между двумя листами. */
export function changedKeys(before: unknown, after: unknown): string[] {
  const a = (before ?? {}) as Record<string, unknown>;
  const b = (after ?? {}) as Record<string, unknown>;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}

/** Мастер изменил эти поля листа героя. */
export function noteMasterEdit(heroId: number, keys: string[]) {
  if (!keys.length) return;
  const map = edits.get(heroId) ?? new Map<string, number>();
  const now = Date.now();
  for (const k of keys) map.set(k, now);
  edits.set(heroId, map);
}

/** Игрок забрал свежий лист (GET /api/sync/characters/<id>). */
export function notePulled(heroId: number) {
  pulled.set(heroId, Date.now());
}

/**
 * Убирает из присланного игроком поля, которые мастер изменил после последнего GET игрока.
 * Возвращает очищенный патч и список отброшенных полей (для отладки и ответа клиенту).
 */
export function protectMasterEdits(heroId: number, patch: Record<string, unknown>): { patch: Record<string, unknown>; kept: string[] } {
  const map = edits.get(heroId);
  if (!map?.size) return { patch, kept: [] };
  const since = pulled.get(heroId) ?? 0;
  const out = { ...patch };
  const kept: string[] = [];
  for (const [k, at] of map) {
    if (at > since) {
      if (k in out) {
        delete out[k];
        kept.push(k);
      }
    } else map.delete(k); // игрок уже видел это значение мастера — защита больше не нужна
  }
  return { patch: out, kept };
}
