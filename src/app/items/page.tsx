import Link from "next/link";
import { connection } from "next/server";
import { entryRefs, findEntry, requireWorld } from "@/lib/world";
import { catalogInfo, getItems, sourceOptions, type Item } from "@/lib/catalog";
import { DAMAGE_TYPES, ITEM_CATEGORIES, RARITIES, label } from "@/lib/catalog/labels";
import { filterItems, formatPrice, parseItemFilter } from "@/lib/catalog/items";
import { hrefWith } from "@/lib/url";
import { resyncCatalog, saveEntryNotes, toggleEntry } from "@/app/actions";
import { AutoForm } from "@/components/filters/AutoForm";
import { Check, Field, Select, TriState, toOptions } from "@/components/filters/fields";
import { PageHead } from "@/components/PageHead";
import { CatalogLayout, MoreFilters, QuickChips, countFilters } from "@/components/CatalogLayout";
import { CatalogSync } from "@/components/CatalogSync";
import { ItemCard } from "@/components/ItemCard";
import { TranslationBar } from "@/components/translate/TranslationBar";
import { localize, parseLang } from "@/lib/translate/view";
import { NotesEditor } from "@/components/NotesEditor";
import { PinButton } from "@/components/PinButton";
import { GiveItemMenu } from "@/components/character/GiveItem";
import { appHeroes } from "@/lib/heroes";
import type { Metadata } from "next";
import { ItemIcon } from "@/components/ItemIcon";
import { pageMeta } from "@/lib/meta";

const PAGE = 100;

export async function generateMetadata({ searchParams }: PageProps<"/items">): Promise<Metadata> {
  const { open } = await searchParams;
  const item = typeof open === "string" ? (await getItems().catch(() => [])).find((i) => i.key === open) : undefined;
  return pageMeta(item?.name ?? "Предметы", "🗡️");
}

export default async function ItemsPage({ searchParams }: PageProps<"/items">) {
  await connection();
  const world = await requireWorld();
  const sp = await searchParams;
  const f = parseItemFilter(sp);
  const lang = parseLang(sp.lang);
  const limit = Math.max(PAGE, Number(sp.limit) || PAGE);
  const openKey = typeof sp.open === "string" ? sp.open : "";

  let all: Item[];
  try {
    all = await getItems();
  } catch (e) {
    return <p className="p-8 text-center text-red-400">Не удалось загрузить каталог предметов: {String(e)}</p>;
  }
  const found = filterItems(all, f);
  const pinned = entryRefs(world.id, "item");
  const { systems, books } = sourceOptions(all);
  const categories = [...new Set(all.map((i) => i.category))].sort((a, b) =>
    label(ITEM_CATEGORIES, a).localeCompare(label(ITEM_CATEGORIES, b), "ru"),
  );
  const meta = catalogInfo("items");

  const pin = openKey ? findEntry(world.id, "item", openKey) : undefined;
  const open = openKey ? (all.find((i) => i.key === openKey) ?? (pin?.data ? (JSON.parse(pin.data) as Item) : null)) : null;

  const filters = (
    <>
      <PageHead title="Предметы" sub={<>Цвет значка показывает редкость. У магических вещей цена примерная (≈).</>} className="mb-3" />
      <AutoForm action="/items">
        {openKey && <input type="hidden" name="open" value={openKey} />}
        <input name="q" type="search" defaultValue={f.q} placeholder="Название: longsword, potion…" className="input w-full" aria-label="Поиск" />
        <Check name="inDesc" checked={f.inDesc} label="искать и в описании" />
        <MoreFilters count={countFilters(sp, ["kind", "category"])}>

        <Field label="Тип">
          <div className="seg">
            {[
              ["", "Все"],
              ["mundane", "Обычные"],
              ["magic", "Магические"],
            ].map(([v, l]) => (
              <label key={v} className="has-[:checked]:bg-panel-2 has-[:checked]:text-text">
                <input type="radio" name="kind" value={v} defaultChecked={f.kind === v} className="sr-only" />
                {l}
              </label>
            ))}
          </div>
        </Field>
        <Field label="Категория">
          <Select name="category" value={f.category} options={toOptions(ITEM_CATEGORIES, categories)} />
        </Field>
        <Field label="Редкость">
          <Select name="rarity" value={f.rarity} options={toOptions(RARITIES)} />
        </Field>
        <Field label="Цена, зм">
          <div className="grid grid-cols-2 gap-2">
            <input name="priceMin" type="number" min={0} defaultValue={f.priceMin ?? ""} placeholder="от" className="input w-full py-1.5 text-sm" />
            <input name="priceMax" type="number" min={0} defaultValue={f.priceMax ?? ""} placeholder="до" className="input w-full py-1.5 text-sm" />
          </div>
        </Field>
        <Field label="Вес до, фнт.">
          <input name="weightMax" type="number" min={0} defaultValue={f.weightMax ?? ""} className="input w-full py-1.5 text-sm" />
        </Field>
        <Field label="Требует настройки">
          <TriState name="attunement" value={f.attunement} />
        </Field>
        <Field label="Урон оружия">
          <Select
            name="damage"
            value={f.damage}
            options={toOptions(DAMAGE_TYPES, ["bludgeoning", "piercing", "slashing"])}
          />
        </Field>
        <Field label="Источник">
          <Select
            name="source"
            value={f.source}
            empty="Все книги"
            groups={[
              { label: "Редакция", options: systems.map((s) => ({ value: s.value, label: `${s.label} (${s.count})` })) },
              { label: "Книга", options: books.map((b) => ({ value: b.value, label: `${b.label} (${b.count})` })) },
            ]}
          />
        </Field>
        <Field label="Сортировка">
          <Select
            name="sort"
            value={f.sort === "name" ? "" : f.sort}
            options={[
              { value: "price", label: "По цене" },
              { value: "rarity", label: "По редкости" },
            ]}
            empty="По имени"
          />
        </Field>
        </MoreFilters>
      </AutoForm>
      <div className="mt-3">
        <QuickChips
          items={[
            { label: "Все", href: hrefWith("/items", sp, { kind: null, category: null }), on: !f.kind && !f.category },
            { label: "Магические", href: hrefWith("/items", sp, { kind: f.kind === "magic" ? null : "magic" }), on: f.kind === "magic" },
            { label: "Обычные", href: hrefWith("/items", sp, { kind: f.kind === "mundane" ? null : "mundane" }), on: f.kind === "mundane" },
            ...(["weapon", "armor", "potion", "wondrous-item"] as const)
              .filter((c) => categories.includes(c))
              .map((c) => ({ label: label(ITEM_CATEGORIES, c), href: hrefWith("/items", sp, { category: f.category === c ? null : c }), on: f.category === c })),
          ]}
        />
      </div>
    </>
  );

  const list = (
    <>
      <p className="mb-1 text-sm text-muted">Найдено: {found.length}</p>
      <ul>
        {found.slice(0, limit).map((i) => (
          <li key={i.key}>
            <Link href={hrefWith("/items", sp, { open: i.key })} scroll={false} aria-current={i.key === openKey ? "true" : undefined} className={`row-link ${i.key === openKey ? "bg-panel-2" : ""}`}>
              <ItemIcon category={i.category} rarity={i.rarity} />
              <span className="min-w-0 flex-1 leading-tight">
                <b className="block truncate">
                  {pinned.has(i.key) && "★ "}
                  {i.name}
                </b>
                <span className="block truncate text-sm text-muted">
                  {[label(ITEM_CATEGORIES, i.category), i.rarity && label(RARITIES, i.rarity).toLowerCase(), i.attunement && "настройка", i.source].filter(Boolean).join(" · ")}
                </span>
              </span>
              <b className="shrink-0 text-right">{i.price !== null && `${i.priceEstimated ? "≈" : ""}${formatPrice(i.price)}`}</b>
            </Link>
          </li>
        ))}
      </ul>
      {found.length > limit && (
        <Link href={hrefWith("/items", sp, { limit: String(limit + PAGE) })} scroll={false} className="btn mt-3 w-full">
          Показать ещё ({found.length - limit})
        </Link>
      )}
      <div className="mt-6 space-y-3">
        <Link href={openKey ? `/items?open=${openKey}` : "/items"} className="btn w-full">
          Сбросить фильтры
        </Link>
        <CatalogSync count={all.length} syncedAt={meta?.syncedAt} resync={resyncCatalog.bind(null, "items")} />
      </div>
    </>
  );

  const loc = open ? localize("item", open, lang) : null;
  const detail = open && loc ? (
    <div className="space-y-3">
      <TranslationBar
        lang={lang}
        hrefRu={hrefWith("/items", sp, { lang: null })}
        hrefEn={hrefWith("/items", sp, { lang: "en" })}
        missing={loc.missing}
        enabled={loc.enabled}
      />
      <ItemCard i={loc.entry} />
      <div className="flex flex-wrap items-start gap-2">
        <GiveItemMenu itemKey={open.key} heroes={appHeroes(world.id)} />
        <PinButton pinned={pinned.has(open.key)} toggle={toggleEntry.bind(null, "item", open.key)} />
      </div>
      {pin && <NotesEditor key={pin.notes} initial={pin.notes} save={saveEntryNotes.bind(null, pin.id)} />}
    </div>
  ) : (
    <p className="hidden rounded-[14px] bg-panel p-10 text-center text-muted lg:block">Выберите предмет из списка</p>
  );

  return <CatalogLayout filters={filters} list={list} detail={detail} />;
}
