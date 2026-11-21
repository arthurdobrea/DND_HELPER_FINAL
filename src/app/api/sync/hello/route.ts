import { json } from "@/lib/sync";
import { WS_PORT } from "@/lib/live";
import { publicUrl } from "@/lib/public-url";

/**
 * Открытая визитка сервера: по ней приложение игрока находит мастера в сети (ключ не нужен, секретов нет).
 * ws — где слушать «звонки» WebSocket: в облаке за HTTPS это wss://<домен>/live, дома — отдельный порт (ws.port).
 */
export const GET = () => {
  const pub = publicUrl();
  return json({ app: "dnd-helper", ws: pub ? { url: `${pub.replace(/^http/, "ws")}/live` } : { port: WS_PORT } });
};
