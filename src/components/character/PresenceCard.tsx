"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { PLAYER_THEMES, TEXTURE_DIR } from "@/lib/player-themes";
import { ONLINE_MS } from "@/lib/presence";
import { ThemeFx } from "@/components/character/ThemeFx";

/** Тема игрока: его цвета и фон из приложения DnD Tracker (текстуры отдаёт /player). Неизвестная тема — оформление мастера. */
function themeStyle(name: string | null): CSSProperties {
  const t = name ? PLAYER_THEMES[name] : undefined;
  if (!t) return {};
  return {
    "--bg": `#${t.bg}`, "--panel": `#${t.panel}`, "--panel-2": `#${t.panel2}`, "--border": `#${t.border}`,
    "--text": `#${t.text}`, "--muted": `#${t.muted}`, "--accent": `#${t.accent}`, "--on-accent": `#${t.bg}`, "--well": `#${t.bg}`,
    "--tile-img": t.tile ? `url(${TEXTURE_DIR}${t.tile})` : "none",
    color: `#${t.text}`,
    // Текстура под полупрозрачным цветом карточки, чтобы текст читался.
    backgroundImage: t.tex ? `linear-gradient(#${t.panel}b3,#${t.panel}b3), url(${TEXTURE_DIR}${t.tex})` : undefined,
  } as CSSProperties;
}

const OFFLINE: CSSProperties = { borderColor: "#ff6b5e66" };

/**
 * Карточка героя: бабл «онлайн» (зелёный) / «офлайн» (красный), тема игрока. Офлайн — карточка свёрнута до шапки.
 * Раз в 4 с спрашивает сервер, на связи ли игрок и какая у него тема.
 */
export function PresenceCard({ id, ageMs, theme, manual = false, head, foot, children }: { id: number; ageMs: number | null; theme: string | null; manual?: boolean; head: ReactNode; foot?: ReactNode; children: ReactNode }) {
  const [st, setSt] = useState({ ageMs, theme });
  const [open, setOpen] = useState(false);
  const router = useRouter();
  useEffect(() => {
    const load = () =>
      fetch("/api/sync/presence", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => j?.[id] && setSt(j[id]))
        .catch(() => {});
    const t = setInterval(load, 4000);
    // WebSocket сервера (порт 3001, cookie входа уходит сама): правка героя — сразу обновить карточку, не ждать опроса.
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout>;
    let wait: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const connect = () => {
      ws = new WebSocket(`ws://${location.hostname}:${process.env.NEXT_PUBLIC_WS_PORT ?? 3001}/`);
      ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data));
        if (m.type !== "changed" || m.hero !== id) return;
        clearTimeout(wait); // пачка правок подряд — одно обновление
        wait = setTimeout(() => { load(); router.refresh(); }, 250);
      };
      ws.onclose = () => { if (!closed) retry = setTimeout(connect, 3000); };
    };
    connect();
    return () => { closed = true; clearInterval(t); clearTimeout(retry); clearTimeout(wait); ws?.close(); };
  }, [id, router]);
  const online = st.ageMs !== null && st.ageMs < ONLINE_MS;
  const live = online || (manual && st.ageMs === null);
  const since = st.ageMs === null ? "ещё не подключался" : st.ageMs < 60_000 ? "офлайн" : `офлайн ${Math.round(st.ageMs / 60_000)} мин`;
  return (
    <div className="card relative p-4" style={{ ...themeStyle(st.theme), ...(live ? {} : OFFLINE) }}>
      {!(live && !online) && <span
        title={online ? "онлайн" : since}
        className="absolute right-3.5 top-3.5 z-[1] h-3 w-3 rounded-full"
        style={{ background: online ? "#4fd1b0" : "#ff6b5e", boxShadow: `0 0 8px ${online ? "#4fd1b0" : "#ff6b5e"}` }}
      />}
      {/* Движение темы (частицы, мигающие звёзды) поверх карточки */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <ThemeFx decor={st.theme ? PLAYER_THEMES[st.theme]?.decor ?? null : null} seed={id} />
      </div>
      {head}
      {live ? (
        children
      ) : (
        <>
          <button type="button" onClick={() => setOpen(!open)} className="mt-2 text-sm text-muted hover:text-text">
            {since} · {open ? "свернуть" : "показать последние данные"}
          </button>
          {open && children}
        </>
      )}
      {foot}
    </div>
  );
}
