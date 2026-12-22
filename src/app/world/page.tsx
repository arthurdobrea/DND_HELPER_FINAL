import { Ico } from "@/components/Ico";
import Link from "next/link";
import { connection } from "next/server";
import { getDb, schema } from "@/lib/db";
import type { WorldEntry } from "@/lib/db/schema";
import { requireWorld, worldEntries } from "@/lib/world";
import { getItems, getSpells, type Item, type Spell } from "@/lib/catalog";
import { ITEM_CATEGORIES, RARITIES, SCHOOLS, label } from "@/lib/catalog/labels";
import { worldCategories } from "@/lib/categories";
import { spellLevelLabel } from "@/lib/catalog/spells";
import type { Monster } from "@/lib/open5e";
import { saveEntryNotes } from "@/app/actions";
import { WorldSidebar, type EntrySummary } from "@/components/world/WorldSidebar";
import { EntryHeader } from "@/components/world/EntryHeader";
import { PageEntryViewer } from "@/components/world/PageEntryViewer";
import { NotesEditor } from "@/components/NotesEditor";
import { SpellCard } from "@/components/SpellCard";
import { ItemCard } from "@/components/ItemCard";
import { StatBlock } from "@/components/StatBlock";
import { TranslationBar } from "@/components/translate/TranslationBar";
import { localize, parseLang } from "@/lib/translate/view";
import { hrefWith } from "@/lib/url";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";
import { getCurrentWorld } from "@/lib/world";
import { findPc } from "@/lib/sync";
import { normalizeSheet } from "@/lib/character";
import { HeroCard } from "@/components/character/HeroCard";

const KIND_ORDER = { page: 0, spell: 1, item: 2, monster: 3, hero: 4 } as const;

function parse<T>(e: WorldEntry): T | null {
  return e.data ? (JSON.parse(e.data) as T) : null;
}

function subtitle(e: WorldEntry, bookTitles: Map<number, string>): string {
  switch (e.kind) {
    case "page":
      return `${bookTitles.get(e.bookId ?? 0) ?? "книга удалена"} · стр. ${e.page}`;
    case "spell": {
      const s = parse<Spell>(e);
      return s ? `${spellLevelLabel(s.level)} · ${label(SCHOOLS, s.school)}` : "";
    }
    case "item": {
      const i = parse<Item>(e);
      return i ? [label(ITEM_CATEGORIES, i.category), i.rarity && label(RARITIES, i.rarity)].filter(Boolean).join(" · ") : "";
    }
    case "monster": {
      const m = parse<Monster>(e);
      return m ? `CR ${m.challenge_rating} · ${m.type}` : "";
    }
    case "hero": {
      const pc = findPc(Number(e.ref));
      const s = pc && normalizeSheet(JSON.parse(pc.data));
      return s ? [s.race, s.className, `ур. ${s.level}`].filter(Boolean).join(" · ") : "героя больше нет";
    }
  }
}

export async function generateMetadata({ searchParams }: PageProps<"/world">): Promise<Metadata> {
  const world = await getCurrentWorld();
  const { e } = await searchParams;
  const entry = world && typeof e === "string" ? worldEntries(world.id).find((x) => String(x.id) === e) : undefined;
  return pageMeta(entry ? entry.title : `Закладки${world ? ` · ${world.name}` : ""}`, "🌍");
}

export default async function WorldPage({ searchParams }: PageProps<"/world">) {
  await connection();
  const world = await requireWorld();
  const sp = await searchParams;
  const { e } = sp;
  const lang = parseLang(sp.lang);

  const bookTitles = new Map(
    getDb().select({ id: schema.books.id, title: schema.books.title }).from(schema.books).all().map((b) => [b.id, b.title]),
  );
  const categories = worldCategories(world.id);
  const groupOrder = (g: string) => {
    const i = categories.findIndex((c) => c.key === g);
    return i < 0 ? categories.length : i;
  };
  const entries = worldEntries(world.id).sort(
    (a, b) =>
      groupOrder(a.grp) - groupOrder(b.grp) ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      (a.kind === "page"
        ? (bookTitles.get(a.bookId ?? 0) ?? "").localeCompare(bookTitles.get(b.bookId ?? 0) ?? "") ||
          (a.page ?? 0) - (b.page ?? 0)
        : a.title.localeCompare(b.title)),
  );
  const summaries: EntrySummary[] = entries.map((x) => ({
    id: x.id,
    kind: x.kind,
    group: x.grp,
    title: x.title,
    subtitle: subtitle(x, bookTitles),
    tags: x.tags,
    hasNotes: x.notes.trim() !== "",
  }));

  const selected = entries.find((x) => String(x.id) === e) ?? entries[0];

  let detail: React.ReactNode = null;
  if (selected) {
    const notes = (
      <NotesEditor key={`${selected.id}:${selected.notes}`} initial={selected.notes} save={saveEntryNotes.bind(null, selected.id)} />
    );
    const header = <EntryHeader key={`header-${selected.id}-${selected.grp}`} categories={categories} entry={{ id: selected.id, kind: selected.kind, group: selected.grp, title: selected.title, tags: selected.tags }} />;

    if (selected.kind === "page") {
      detail =
        selected.bookId && bookTitles.has(selected.bookId) ? (
          <div className="flex h-full min-h-0 flex-col">
            {header}
            <PageEntryViewer
              key={`page-${selected.id}`}
              bookId={selected.bookId}
              page={selected.page ?? 1}
              notes={notes}
              hasNotes={selected.notes.trim() !== ""}
            />
          </div>
        ) : (
          <div className="p-4">
            {header}
            <p className="mt-4 text-red-400">Книга этой закладки удалена.</p>
          </div>
        );
    } else {
      // Заклинания/предметы — свежая версия из каталога, если есть; иначе сохранённая копия.
      let card: React.ReactNode = null;
      let missing: string[] = [];
      let enabled = false;
      if (selected.kind === "spell") {
        const s = (await getSpells().catch(() => [])).find((x) => x.key === selected.ref) ?? parse<Spell>(selected);
        const loc = s && localize("spell", s, lang);
        if (loc) ({ missing, enabled } = loc);
        card = loc && <SpellCard s={loc.entry} />;
      } else if (selected.kind === "item") {
        const i = (await getItems().catch(() => [])).find((x) => x.key === selected.ref) ?? parse<Item>(selected);
        const loc = i && localize("item", i, lang);
        if (loc) ({ missing, enabled } = loc);
        card = loc && <ItemCard i={loc.entry} />;
      } else if (selected.kind === "hero") {
        // Живая карточка героя из базы, а не копия: хиты и бабл связи всегда свежие.
        const pc = findPc(Number(selected.ref));
        card = pc && <HeroCard id={pc.id} s={normalizeSheet(JSON.parse(pc.data))} pinned />;
      } else {
        const m = parse<Monster>(selected);
        const loc = m && localize("monster", m, lang);
        if (loc) ({ missing, enabled } = loc);
        card = loc && <StatBlock m={loc.entry} lang={lang} />;
      }
      const bar = card && selected.kind !== "hero" && (
        <TranslationBar
          lang={lang}
          hrefRu={hrefWith("/world", sp, { lang: null })}
          hrefEn={hrefWith("/world", sp, { lang: "en" })}
          missing={missing}
          enabled={enabled}
        />
      );
      detail = (
        <div className="h-full overflow-y-auto">
          {header}
          <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-3">
              {bar}
              {card ?? <p className="text-red-400">Нет данных записи</p>}
            </div>
            <div className="space-y-3">{notes}</div>
          </div>
        </div>
      );
    }
  }

  return (
    <div className="flex flex-1 lg:h-[calc(100dvh-var(--header-h,49px))] lg:flex-none lg:overflow-hidden">
      <WorldSidebar worldName={world.name} categories={categories} entries={summaries} selectedId={selected?.id ?? null} />
      <section className="min-w-0 flex-1">
        {detail ?? (
          <div className="mx-auto max-w-xl p-10 text-center">
            <h2 className="font-display text-2xl">В мире «{world.name}» пока нет закладок</h2>
            <p className="mt-2 text-muted">Добавляйте их кнопкой «<Ico e="🔖" /> В закладки мира» или клавишей B в книге.</p>
            <div className="mt-6 grid grid-cols-2 gap-2">
              <Link href="/books" className="btn"><Ico e="📖" /> Страницы книг</Link>
              <Link href="/spells" className="btn"><Ico e="✨" /> Заклинания</Link>
              <Link href="/items" className="btn"><Ico e="🗡️" /> Предметы</Link>
              <Link href="/monsters" className="btn"><Ico e="🐲" /> Монстры</Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
