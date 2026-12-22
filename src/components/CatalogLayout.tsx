import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Каталог: слева заголовок, поиск, быстрые фильтры и список, справа карточка.
 * Широкий экран: колонки прокручиваются независимо, карточка всегда на виду.
 * Узкий экран: карточка стоит первой и закреплена под шапкой (не выше 45% экрана), список листается под ней.
 */
export function CatalogLayout({ filters, list, detail }: { filters: ReactNode; list: ReactNode; detail: ReactNode }) {
  return (
    <div className="grid flex-1 lg:h-[calc(100dvh-var(--header-h,49px))] lg:flex-none lg:grid-cols-[minmax(22rem,5fr)_minmax(0,7fr)] lg:overflow-hidden">
      <section className="order-2 p-4 sm:px-6 lg:order-none lg:overflow-y-auto lg:pr-3">
        {filters}
        <div className="mt-4">{list}</div>
      </section>
      <section className="sticky top-[var(--header-h,49px)] z-10 order-1 max-h-[45dvh] overflow-y-auto border-b border-border bg-bg p-4 empty:hidden sm:px-6 lg:static lg:order-none lg:max-h-none lg:border-b-0 lg:pl-3">
        <div className="max-w-[52rem]">{detail}</div>
      </section>
    </div>
  );
}

/** Подробные фильтры под кнопкой: открытое состояние переживает смену фильтров. */
export function MoreFilters({ count, children }: { count: number; children: ReactNode }) {
  return (
    <details className="group rounded-xl bg-panel">
      <summary className="flex min-h-11 list-none items-center gap-2 px-3.5 font-bold">
        Все фильтры
        {count > 0 && <span className="rounded-full bg-accent px-2 text-sm text-on-accent">{count}</span>}
        <span className="ml-auto text-muted transition-transform group-open:rotate-90">▸</span>
      </summary>
      <div className="space-y-3 p-3.5 pt-1">{children}</div>
    </details>
  );
}

/** Сколько подробных фильтров включено (поиск, открытая карточка и язык не в счёт). */
export function countFilters(sp: Record<string, string | string[] | undefined>, skip: string[] = []): number {
  const no = new Set(["q", "open", "limit", "lang", "inDesc", ...skip]);
  return Object.entries(sp).filter(([k, v]) => !no.has(k) && (Array.isArray(v) ? v.some(Boolean) : !!v)).length;
}

export function QuickChips({ items }: { items: { label: string; href: string; on: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((i) => (
        <Link key={i.label} href={i.href} scroll={false} className={`chip ${i.on ? "chip-on" : ""}`} aria-current={i.on ? "true" : undefined}>
          {i.label}
        </Link>
      ))}
    </div>
  );
}
