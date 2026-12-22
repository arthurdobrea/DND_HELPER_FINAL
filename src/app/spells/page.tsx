import Link from "next/link";
import { connection } from "next/server";
import { entryRefs, findEntry, requireWorld } from "@/lib/world";
import { catalogInfo, getSpells, sourceOptions, type Spell } from "@/lib/catalog";
import { ABILITIES, CASTING_TIMES, CLASSES, CONDITIONS, DAMAGE_TYPES, SCHOOLS, label } from "@/lib/catalog/labels";
import { SPELL_EFFECTS, filterSpells, parseSpellFilter, spellLevelLabel } from "@/lib/catalog/spells";
import { hrefWith } from "@/lib/url";
import { resyncCatalog, saveEntryNotes, toggleEntry } from "@/app/actions";
import { AutoForm } from "@/components/filters/AutoForm";
import { Check, Chips, Field, Select, TriState, toOptions } from "@/components/filters/fields";
import { PageHead } from "@/components/PageHead";
import { CatalogLayout, MoreFilters, QuickChips, countFilters } from "@/components/CatalogLayout";
import { CatalogSync } from "@/components/CatalogSync";
import { NotesEditor } from "@/components/NotesEditor";
import { PinButton } from "@/components/PinButton";
import { SpellCard } from "@/components/SpellCard";
import { TranslationBar } from "@/components/translate/TranslationBar";
import { localize, parseLang } from "@/lib/translate/view";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";

const PAGE = 100;
const LEVELS = Array.from({ length: 10 }, (_, l) => ({ value: String(l), label: spellLevelLabel(l) }));

export async function generateMetadata({ searchParams }: PageProps<"/spells">): Promise<Metadata> {
  const { open } = await searchParams;
  const spell = typeof open === "string" ? (await getSpells().catch(() => [])).find((s) => s.key === open) : undefined;
  return pageMeta(spell?.name ?? "Заклинания", "✨");
}

export default async function SpellsPage({ searchParams }: PageProps<"/spells">) {
  await connection();
  const world = await requireWorld();
  const sp = await searchParams;
  const f = parseSpellFilter(sp);
  const lang = parseLang(sp.lang);
  const limit = Math.max(PAGE, Number(sp.limit) || PAGE);
  const openKey = typeof sp.open === "string" ? sp.open : "";

  let all: Spell[];
  try {
    all = await getSpells();
  } catch (e) {
    return <p className="p-8 text-center text-red-400">Не удалось загрузить каталог заклинаний: {String(e)}</p>;
  }
  const found = filterSpells(all, f);
  const pinned = entryRefs(world.id, "spell");
  const { systems, books } = sourceOptions(all);
  const meta = catalogInfo("spells");

  // Карточка: из каталога, а если запись пропала после обновления — из копии в избранном.
  const pin = openKey ? findEntry(world.id, "spell", openKey) : undefined;
  const open = openKey ? (all.find((s) => s.key === openKey) ?? (pin?.data ? (JSON.parse(pin.data) as Spell) : null)) : null;

  const filters = (
    <>
      <PageHead title="Заклинания" sub={<>Слева круг: 0 означает заговор.</>} className="mb-3" />
      <AutoForm action="/spells">
        {openKey && <input type="hidden" name="open" value={openKey} />}
        <input name="q" type="search" defaultValue={f.q} placeholder="Название: fireball, cure…" className="input w-full" aria-label="Поиск" />
        <Check name="inDesc" checked={f.inDesc} label="искать и в описании" />
        <MoreFilters count={countFilters(sp, ["levelMin", "levelMax", "concentration", "ritual"])}>

        <Field label="Назначение (по описанию)">
          <Chips name="effect" values={f.effects} options={toOptions(SPELL_EFFECTS)} />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Круг от">
            <Select name="levelMin" value={f.levelMin === 0 ? "" : String(f.levelMin)} options={LEVELS} empty="—" />
          </Field>
          <Field label="до">
            <Select name="levelMax" value={f.levelMax === 9 ? "" : String(f.levelMax)} options={LEVELS} empty="—" />
          </Field>
        </div>
        <Field label="Класс">
          <Select name="cls" value={f.cls} options={toOptions(CLASSES)} />
        </Field>
        <Field label="Школа">
          <Select name="school" value={f.school} options={toOptions(SCHOOLS)} />
        </Field>
        <Field label="Время накладывания">
          <Select name="castingTime" value={f.castingTime} options={toOptions(CASTING_TIMES)} />
        </Field>
        <Field label="Тип урона">
          <Select name="damage" value={f.damage} options={toOptions(DAMAGE_TYPES)} />
        </Field>
        <Field label="Накладывает состояние">
          <Select name="condition" value={f.condition} options={toOptions(CONDITIONS)} />
        </Field>
        <Field label="Спасбросок">
          <Select name="save" value={f.save} options={[{ value: "any", label: "Любой спасбросок" }, ...toOptions(ABILITIES)]} />
        </Field>
        <Field label="Концентрация">
          <TriState name="concentration" value={f.concentration} />
        </Field>
        <Field label="Ритуал">
          <TriState name="ritual" value={f.ritual} />
        </Field>
        <Field label="Бросок атаки">
          <TriState name="attack" value={f.attack} />
        </Field>
        <Check name="noMaterial" checked={f.noMaterial} label="без материальных компонентов" />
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
          <Select name="sort" value={f.sort === "name" ? "" : f.sort} options={[{ value: "level", label: "По кругу" }]} empty="По имени" />
        </Field>
        </MoreFilters>
      </AutoForm>
      <div className="mt-3">
        <QuickChips
          items={[
            { label: "Все", href: hrefWith("/spells", sp, { levelMin: null, levelMax: null, concentration: null, ritual: null }), on: f.levelMin === 0 && f.levelMax === 9 && !f.concentration && !f.ritual },
            { label: "Заговоры", href: hrefWith("/spells", sp, { levelMin: null, levelMax: "0" }), on: f.levelMin === 0 && f.levelMax === 0 },
            ...[1, 2, 3, 4, 5].map((n) => ({ label: `${n} круг`, href: hrefWith("/spells", sp, { levelMin: String(n), levelMax: String(n) }), on: f.levelMin === n && f.levelMax === n })),
            { label: "Без концентрации", href: hrefWith("/spells", sp, { concentration: f.concentration === "no" ? null : "no" }), on: f.concentration === "no" },
            { label: "Ритуалы", href: hrefWith("/spells", sp, { ritual: f.ritual === "yes" ? null : "yes" }), on: f.ritual === "yes" },
          ]}
        />
      </div>
    </>
  );

  const list = (
    <>
      <p className="mb-1 text-sm text-muted">Найдено: {found.length}</p>
      <ul>
        {found.slice(0, limit).map((s) => (
          <li key={s.key}>
            <Link href={hrefWith("/spells", sp, { open: s.key })} scroll={false} aria-current={s.key === openKey ? "true" : undefined} className={`row-link ${s.key === openKey ? "bg-panel-2" : ""}`}>
              <span className="w-10 shrink-0 text-center font-display text-xl leading-none">{s.level}</span>
              <span className="min-w-0 flex-1 leading-tight">
                <b className="block truncate">
                  {pinned.has(s.key) && "★ "}
                  {s.name}
                </b>
                <span className="block truncate text-sm text-muted">
                  {[label(SCHOOLS, s.school), s.concentration && "концентрация", s.ritual && "ритуал", s.source].filter(Boolean).join(" · ")}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {found.length > limit && (
        <Link href={hrefWith("/spells", sp, { limit: String(limit + PAGE) })} scroll={false} className="btn mt-3 w-full">
          Показать ещё ({found.length - limit})
        </Link>
      )}
      <div className="mt-6 space-y-3">
        <Link href={openKey ? `/spells?open=${openKey}` : "/spells"} className="btn w-full">
          Сбросить фильтры
        </Link>
        <CatalogSync count={all.length} syncedAt={meta?.syncedAt} resync={resyncCatalog.bind(null, "spells")} />
      </div>
    </>
  );

  const loc = open ? localize("spell", open, lang) : null;
  const detail = open && loc ? (
    <div className="space-y-3">
      <TranslationBar
        lang={lang}
        hrefRu={hrefWith("/spells", sp, { lang: null })}
        hrefEn={hrefWith("/spells", sp, { lang: "en" })}
        missing={loc.missing}
        enabled={loc.enabled}
      />
      <SpellCard s={loc.entry} />
      <PinButton pinned={pinned.has(open.key)} toggle={toggleEntry.bind(null, "spell", open.key)} />
      {pin && <NotesEditor key={pin.notes} initial={pin.notes} save={saveEntryNotes.bind(null, pin.id)} />}
    </div>
  ) : (
    <p className="hidden rounded-[14px] bg-panel p-10 text-center text-muted lg:block">Выберите заклинание из списка</p>
  );

  return <CatalogLayout filters={filters} list={list} detail={detail} />;
}
