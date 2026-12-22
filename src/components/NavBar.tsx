"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { advanceBattle, logout } from "@/app/actions";
import { Dice } from "@/components/Dice";
import { Ico, type IcoName } from "@/components/Ico";
import type { BattleBrief } from "@/lib/battle-store";
import { Modal } from "@/components/Modal";
import { NAV, activeHref } from "@/lib/nav";

type Hit = { href: string; title: string; sub: string; icon: string };
const ALL = NAV.flatMap((g) => g.items);

/** Ctrl+K: разделы сразу, остальное — с сервера. Стрелки и Enter работают с клавиатуры. */
function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ q: string; items: Hit[] }>({ q: "", items: [] });
  const [idx, setIdx] = useState(0);
  const needle = q.trim().toLowerCase();

  useEffect(() => {
    if (needle.length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/find?${new URLSearchParams({ q: needle })}`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d: { items: Hit[] }) => setRes({ q: needle, items: d.items }))
        .catch(() => {});
    }, 160);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [needle]);

  const pages: Hit[] = ALL.filter((i) => !needle || i.label.toLowerCase().includes(needle)).map((i) => ({ href: i.href, title: i.label, sub: "Раздел", icon: i.icon }));
  const items = [...pages, ...(needle.length >= 2 ? res.items : [])];
  const cur = Math.min(idx, Math.max(0, items.length - 1));
  const open = (h?: Hit) => {
    if (!h) return;
    onClose();
    router.push(h.href);
  };
  return (
    <Modal title="Поиск" onClose={onClose}>
      <input
        autoFocus
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setIdx(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setIdx(Math.max(0, Math.min(items.length - 1, cur + (e.key === "ArrowDown" ? 1 : -1))));
          } else if (e.key === "Enter") {
            e.preventDefault();
            open(items[cur]);
          }
        }}
        placeholder="Раздел, герой, монстр, заклинание, предмет"
        aria-label="Поиск везде"
        className="input w-full text-lg"
      />
      <ul className="mt-3 max-h-[56vh] overflow-y-auto">
        {items.map((h, i) => (
          <li key={`${h.href}-${i}`}>
            <button
              type="button"
              ref={i === cur ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
              onClick={() => open(h)}
              onMouseMove={() => setIdx(i)}
              className={`row-link ${i === cur ? "bg-panel-2" : ""}`}
            >
              <Ico n={h.icon as IcoName} size={20} className="text-accent" />
              <span className="min-w-0 flex-1 truncate font-bold">{h.title}</span>
              <span className="max-w-[45%] truncate text-sm text-muted">{h.sub}</span>
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="p-4 text-center text-muted">{res.q === needle || needle.length < 2 ? "Ничего не нашлось" : "Ищу…"}</li>}
      </ul>
    </Modal>
  );
}

/** Чей ход: видно на любой странице, кроме самого боя (там свои кнопки). */
function BattleStrip({ initial, path }: { initial: BattleBrief | null; path: string }) {
  const [b, setB] = useState(initial);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (path === "/battle") return;
    const load = () =>
      fetch("/api/battle", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setB(d.brief))
        .catch(() => {});
    load();
    window.addEventListener("dnd:battle", load);
    return () => window.removeEventListener("dnd:battle", load);
  }, [path]);
  if (path === "/battle" || !b) return null;
  return (
    <>
      <Link href="/battle" className="hidden max-w-56 leading-tight sm:block">
        <span className="block truncate text-xs text-muted">{b.started ? `Раунд ${b.round}, ходит` : "Бой собран"}</span>
        <span className="block truncate font-bold">{b.started ? (b.active ?? "—") : `Участников: ${b.count}`}</span>
      </Link>
      {b.started ? (
        <button type="button" className="btn btn-primary" disabled={pending} title={`Следующий ход (сейчас ${b.active ?? "—"})`} onClick={() => start(async () => setB(await advanceBattle()))}>
          Дальше
        </button>
      ) : (
        <Link href="/battle" className="btn btn-primary">В бой</Link>
      )}
    </>
  );
}

export function NavBar({ worldName, battle }: { worldName?: string; battle: BattleBrief | null }) {
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement>(null);
  const [modal, setModal] = useState<null | "find" | "dice" | "menu">(null);
  const active = activeHref(pathname);

  // Фактическая высота шапки → CSS-переменная --header-h: раскладка (колонки каталога, вьюер) считает от неё.
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty("--header-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pathname]);

  useEffect(() => {
    if (!worldName) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") {
        e.preventDefault();
        setModal("find");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [worldName]);

  if (pathname === "/login") return null;
  const close = () => setModal(null);

  // Мир ещё не выбран: только название и выход.
  if (!worldName)
    return (
      <header ref={headerRef} className="order-first flex w-full items-center border-b border-border px-5 py-3">
        <Link href="/worlds" className="font-display text-xl">DnD Helper</Link>
        <Logout className="ml-auto" />
      </header>
    );

  const item = (href: string, label: string, icon: IcoName) => (
    <Link
      key={href}
      href={href}
      title={label}
      aria-current={active === href ? "page" : undefined}
      className={`relative flex min-h-[2.15rem] shrink-0 items-center gap-3 rounded-[10px] px-2.5 font-medium max-[1080px]:justify-center max-[1080px]:px-0 ${
        active === href ? "bg-panel-2 font-bold text-accent" : "text-muted hover:bg-white/5 hover:text-text"
      }`}
    >
      <Ico n={icon} size={21} />
      <span className="truncate max-[1080px]:hidden">{label}</span>
    </Link>
  );
  const onWorlds = pathname === "/worlds";
  const bar: [string, string, IcoName][] = [
    ["/table", "Стол", "table"],
    ["/battle", "Бой", "sword"],
    ["/heroes", "Герои", "people"],
    ["/ai-forge", "Кузница", "anvil"],
  ];

  return (
    <>
      <nav aria-label="Разделы" className="app-rail sticky top-0 flex h-dvh w-[15rem] shrink-0 flex-col gap-0.5 overflow-y-auto bg-rail p-3 max-[1080px]:w-[4.1rem] max-[1080px]:px-2 max-sm:hidden">
        <Link
          href="/worlds"
          title="Сменить мир"
          className={`mb-1 flex min-h-[3.2rem] shrink-0 items-center gap-3 rounded-[10px] bg-panel px-2.5 max-[1080px]:justify-center max-[1080px]:px-0 ${onWorlds ? "text-accent" : "hover:brightness-125"}`}
        >
          <Ico n="world" size={21} />
          <span className="min-w-0 leading-tight max-[1080px]:hidden">
            <b className="block truncate">{worldName}</b>
            <span className="block text-xs text-muted">Сменить мир</span>
          </span>
        </Link>
        {NAV.map((g, i) => (
          <div key={i} className="contents">
            {g.title && <span className="shrink-0 px-2.5 pt-1.5 text-xs font-medium text-muted/80 max-[1080px]:hidden">{g.title}</span>}
            {g.items.map((x) => item(x.href, x.label, x.icon))}
          </div>
        ))}
        <Logout className="mt-auto shrink-0 pt-3 text-center max-[1080px]:hidden" />
      </nav>

      <header ref={headerRef} className="app-top sticky top-0 z-20 flex items-center gap-2.5 border-b border-border bg-bg/95 px-4 py-2.5 backdrop-blur sm:px-6">
        <button type="button" onClick={() => setModal("find")} className="flex min-h-11 min-w-0 max-w-[27rem] flex-1 items-center gap-2.5 rounded-xl border border-border bg-panel px-3.5 text-left text-muted hover:text-text">
          <Ico n="search" size={20} />
          <span className="truncate">Найти или перейти</span>
          <kbd className="ml-auto hidden font-sans text-xs whitespace-nowrap text-muted/80 md:inline">Ctrl K</kbd>
        </button>
        <div className="ml-auto flex items-center gap-2.5">
          <BattleStrip initial={battle} path={pathname} />
          <button type="button" className="btn h-11 w-11 !p-0" onClick={() => setModal("dice")} aria-label="Бросить кости" title="Бросить кости">
            <Ico n="dice" size={22} />
          </button>
        </div>
      </header>

      <nav aria-label="Быстрые разделы" className="app-bar fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 bg-rail pb-[env(safe-area-inset-bottom)] sm:hidden">
        {bar.map(([href, label, icon]) => (
          <Link key={href} href={href} className={`grid min-h-[3.7rem] place-items-center content-center gap-0.5 text-xs ${active === href ? "font-bold text-accent" : "text-muted"}`}>
            <Ico n={icon} size={22} />
            {label}
          </Link>
        ))}
        <button type="button" onClick={() => setModal("menu")} className="grid min-h-[3.7rem] place-items-center content-center gap-0.5 text-xs text-muted">
          <Ico n="more" size={22} />
          Ещё
        </button>
      </nav>

      {modal === "find" && <Palette onClose={close} />}
      {modal === "dice" && (
        <Modal title="Кости" onClose={close}>
          <Dice />
        </Modal>
      )}
      {modal === "menu" && (
        <Modal title="Разделы" onClose={close}>
          {NAV.map((g, i) => (
            <div key={i}>
              {g.title && <p className="mt-3 text-sm text-muted">{g.title}</p>}
              {g.items.map((x) => (
                <Link key={x.href} href={x.href} onClick={close} className="flex min-h-12 items-center gap-3 font-medium">
                  <Ico n={x.icon} size={21} /> {x.label}
                </Link>
              ))}
            </div>
          ))}
          <Link href="/worlds" onClick={close} className="mt-3 flex min-h-12 items-center gap-3 border-t border-border font-medium">
            <Ico n="world" size={21} /> Сменить мир
          </Link>
          <Logout />
        </Modal>
      )}
    </>
  );
}

function Logout({ className = "" }: { className?: string }) {
  return (
    <form action={logout} className={className}>
      <button className="min-h-8 text-sm text-muted hover:text-text">Выйти</button>
    </form>
  );
}
