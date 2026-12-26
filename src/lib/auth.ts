export const AUTH_COOKIE = "dnd_key";

/** Ключ доступа из env. Если не задан — вход без ключа. */
export function getAccessKey(): string | undefined {
  const key = process.env.ACCESS_KEY?.trim();
  return key ? key : undefined;
}

/** Куда вернуть после входа: только страница этого сайта. «//чужой.сайт» и «/\чужой.сайт» браузер счёл бы другим адресом. */
export const safeNext = (next: string) => (/^\/(?![/\\])/.test(next) ? next : "/");

export function isAuthorized(cookieValue: string | undefined): boolean {
  const key = getAccessKey();
  return !key || cookieValue === key;
}
