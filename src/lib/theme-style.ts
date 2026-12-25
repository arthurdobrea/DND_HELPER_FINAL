import type { CSSProperties } from "react";
import { PLAYER_THEMES, TEXTURE_DIR } from "@/lib/player-themes";

/** Тема игрока: его цвета и фон из приложения DnD Tracker (текстуры отдаёт /player). Неизвестная тема — оформление мастера. */
export function themeStyle(name: string | null): CSSProperties {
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
