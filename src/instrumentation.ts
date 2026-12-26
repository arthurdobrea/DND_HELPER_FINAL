/** Один раз при старте сервера: копия данных и WebSocket для приложения игрока и страниц мастера. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  (await import("@/lib/backup")).startBackups();
  (await import("@/lib/live")).startLive();
}
