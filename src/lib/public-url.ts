/** Публичный адрес сервера в облаке (PUBLIC_URL=https://dnd.example.com), без «/» в конце. Пусто — домашний режим (LAN). */
export const publicUrl = () => (process.env.PUBLIC_URL ?? "").trim().replace(/\/+$/, "");
