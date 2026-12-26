"use client";

import { useState, useTransition } from "react";
import { shareLoot } from "@/app/battle/loot-actions";
import { Ico } from "@/components/Ico";
import { Modal } from "@/components/Modal";
import { RARITIES, label } from "@/lib/catalog/labels";
import { coinsText, coinsToGp, isDown, isEnemy, lootLeft, titleOf, type Battle, type Combatant, type Wave } from "@/lib/battle";
import { xpForCr } from "@/lib/encounter";
import type { Use } from "@/lib/uses";

/** Легендарные действия, «N в день» и перезарядка: нажатие тратит, повторное возвращает. */
export function Uses({ c, uses, onChange }: { c: Combatant; uses: Use[]; onChange: (patch: Partial<Combatant>, log: string) => void }) {
  const [rolled, setRolled] = useState<Record<string, number>>({});
  if (uses.length === 0) return null;
  const spentOf = (u: Use) => Math.min(u.max, c.spent?.[u.key] ?? 0);
  const set = (u: Use, n: number, log: string) => onChange({ spent: { ...c.spent, [u.key]: n } }, `${titleOf(c)}: ${log}`);
  return (
    <div className="mt-5">
      <h3 className="mb-2 font-display text-lg">Что потрачено</h3>
      <ul className="space-y-2">
        {uses.map((u) => {
          const spent = spentOf(u);
          const left = u.max - spent;
          return (
            <li key={u.key} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className={`min-w-0 flex-[1_1_11rem] leading-tight ${left === 0 ? "text-muted line-through" : ""}`}>{u.name}</span>
              <span className="flex gap-1.5">
                {Array.from({ length: u.max }, (_, i) => {
                  const ready = i < left;
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-label={`${u.name}: ${ready ? "потратить" : "вернуть"}`}
                      title={ready ? "Потратить" : "Вернуть"}
                      onClick={() => set(u, ready ? spent + 1 : spent - 1, ready ? `потрачено «${u.name}», осталось ${left - 1}` : `вернулось «${u.name}»`)}
                      className={`h-9 w-9 cursor-pointer rounded-full border-2 border-text ${ready ? "bg-text" : "bg-transparent opacity-50"}`}
                    />
                  );
                })}
              </span>
              {u.kind === "legendary" && spent > 0 && (
                <button type="button" className="btn btn-ghost" title="В начале хода этого врага" onClick={() => set(u, 0, "легендарные действия вернулись")}>
                  Вернуть все
                </button>
              )}
              {u.kind === "roll" && (spent > 0 || rolled[u.key]) && (
                <span className="flex items-center gap-2">
                  {spent > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      title="Бросок d6 в начале хода этого врага"
                      onClick={() => {
                        const d = 1 + Math.floor(Math.random() * 6);
                        setRolled((r) => ({ ...r, [u.key]: d }));
                        if (d >= u.from!) set(u, 0, `на d6 выпало ${d}, вернулось «${u.name}»`);
                      }}
                    >
                      <Ico n="dice" /> Вернётся при {u.from === 6 ? "6" : `${u.from}–6`}
                    </button>
                  )}
                  {rolled[u.key] && <span role="status" className="text-sm text-muted">выпало {rolled[u.key]}{spent === 0 ? ", готово" : ""}</span>}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export type Concentration = { id: string; dc: number; spell: string; down: boolean };

/** Напоминание после урона по тому, кто держит концентрацию. */
export function ConcentrationNote({ who, data, onKeep, onLose }: { who: Combatant; data: Concentration; onKeep: () => void; onLose: () => void }) {
  const what = data.spell ? `«${data.spell}»` : "концентрацию";
  return (
    <div role="alert" className="card flex flex-wrap items-center gap-3 !border-[#f3b562] p-4">
      <p className="min-w-0 flex-[1_1_16rem] text-lg leading-snug">
        {data.down ? (
          <><b>{titleOf(who)}</b> без сознания и теряет {what}.</>
        ) : (
          <><b>{titleOf(who)}</b> держит {what}: спасбросок Телосложения, <b>Сл {data.dc}</b>.</>
        )}
        {who.kind === "hero" && <span className="block text-sm text-muted">Если концентрация сбита, игрок снимает её у себя в приложении.</span>}
      </p>
      {!data.down && <button type="button" className="btn btn-primary" onClick={onKeep}>Удержал</button>}
      <button type="button" className="btn" onClick={onLose}>{data.down ? "Понятно" : "Потерял"}</button>
    </div>
  );
}

const groupNames = (list: { name: string }[]) =>
  [...list.reduce((m, c) => m.set(c.name, (m.get(c.name) ?? 0) + 1), new Map<string, number>())].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)).join(", ");

/** Подкрепление: группы, собранные заранее. Игроки их не видят, пока вы их не выпустите. */
export function Waves({ waves, onAdd, onRelease, onRemove }: { waves: Wave[]; onAdd: (id: string | null) => void; onRelease: (w: Wave) => void; onRemove: (w: Wave) => void }) {
  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-display text-xl">Подкрепление</h2>
        <button type="button" className="btn" onClick={() => onAdd(null)}>
          <Ico n="plus" /> Собрать волну
        </button>
      </div>
      {waves.length === 0 && <p className="mt-2 text-sm text-muted">Соберите врагов заранее и выпустите их одной кнопкой, когда придёт время.</p>}
      <ul>
        {waves.map((w) => (
          <li key={w.id} className="mt-3 border-t border-border pt-3">
            <b className="block">{w.name}</b>
            <span className="block text-sm break-words text-muted">{groupNames(w.units)}</span>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={() => onRelease(w)}>Выпустить</button>
              <button type="button" className="btn btn-ghost" onClick={() => onAdd(w.id)}>Добавить</button>
              <button type="button" className="btn btn-ghost btn-danger" aria-label={`Убрать «${w.name}»`} onClick={() => onRemove(w)}><Ico n="trash" /></button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Опыт и добыча с поверженных: одни и те же числа для карточки сбоку и для итога. */
export function tally(b: Battle) {
  const fallen = b.combatants.filter((c) => isEnemy(c) && isDown(c));
  const heroes = b.combatants.filter((c) => c.kind === "hero");
  const xp = fallen.reduce((n, c) => n + xpForCr(c.cr), 0);
  return { fallen, heroes, xp, each: heroes.length ? Math.floor(xp / heroes.length) : 0 };
}

/** Итог боя: что вынесла партия, опыт и добыча. Отсюда добычу выкладывают игрокам и заканчивают бой. */
export function Summary({ battle, onShared, onSaveHp, onFinish, onClose }: { battle: Battle; onShared: () => void; onSaveHp: () => Promise<void>; onFinish: () => void; onClose: () => void }) {
  const { fallen, xp, each } = tally(battle);
  const side = battle.combatants.filter((c) => !isEnemy(c));
  const alive = battle.combatants.filter((c) => isEnemy(c) && !isDown(c));
  const left = lootLeft(battle);
  const gp = Math.round(coinsToGp(left.coins));
  const hasLoot = coinsToGp(left.coins) > 0 || left.items.length + left.trophies.length > 0;
  const shared = battle.combatants.some((c) => c.loot?.shared);
  const [pending, start] = useTransition();
  const [hpSaved, setHpSaved] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal title="Итог боя" onClose={onClose}>
      <div className="mb-4 flex items-center gap-3">
        <h2 className="mr-auto font-display text-2xl">Итог боя</h2>
        <button type="button" className="btn" onClick={onClose}>Вернуться</button>
      </div>
      {side.length > 0 && (
        <table className="w-full text-left">
          <thead className="text-sm text-muted">
            <tr><th className="pb-1 font-normal">Партия</th><th className="pb-1 text-right font-normal">Получил урона</th><th className="pb-1 text-right font-normal">Вылечен</th><th className="pb-1 text-right font-normal">Хиты</th></tr>
          </thead>
          <tbody>
            {side.map((c) => (
              <tr key={c.id} className="border-t border-border align-top">
                <td className="py-2 pr-2 break-words"><b>{c.name}</b>{c.downs ? <span className="block text-sm text-blood">{isDown(c) ? "без сознания" : c.downs > 1 ? `падал, раз: ${c.downs}` : "падал"}</span> : null}</td>
                <td className="py-2 text-right tabular-nums">{c.taken ?? 0}</td>
                <td className="py-2 text-right tabular-nums">{c.healed ?? 0}</td>
                <td className="py-2 text-right tabular-nums">{Math.max(0, c.hp)} / {c.hpMax}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <dl className="mt-4 space-y-2">
        <div><dt className="text-sm text-muted">Повержены</dt><dd>{fallen.length ? groupNames(fallen) : "никто"}</dd></div>
        {alive.length > 0 && <div><dt className="text-sm text-muted">Ещё на ногах</dt><dd>{groupNames(alive)}</dd></div>}
        <div><dt className="text-sm text-muted">Опыт</dt><dd><b>{xp}</b>{each > 0 && `, по ${each} на героя`}</dd></div>
        <div>
          <dt className="text-sm text-muted">Добыча</dt>
          <dd>
            {hasLoot ? (
              <>
                {coinsText(left.coins)}{gp > 0 && <span className="text-muted"> ≈ {gp} зм</span>}
                <ul className="mt-1">
                  {left.items.map((i, n) => <li key={n}>{i.name}{i.rarity && <span className="text-muted">, {label(RARITIES, i.rarity).toLowerCase()}</span>}</li>)}
                  {left.trophies.map((t, n) => <li key={`t${n}`} className="text-muted">{t}</li>)}
                </ul>
              </>
            ) : shared ? "выложена игрокам" : "нет"}
          </dd>
        </div>
      </dl>
      {error && <p role="alert" className="mt-3 text-blood">{error}</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        {hasLoot && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={pending}
            onClick={() => start(async () => {
              const e = await shareLoot(left);
              setError(e ?? "");
              if (!e) onShared();
            })}
          >
            <Ico n="gift" /> Добычу игрокам на делёж
          </button>
        )}
        {side.some((c) => c.sheetId > 0) && (
          <button type="button" className="btn" disabled={pending || hpSaved} onClick={() => start(async () => { await onSaveHp(); setHpSaved(true); })}>
            <Ico n="save" /> {hpSaved ? "Хиты записаны" : "Хиты героев в листы"}
          </button>
        )}
        <button
          type="button"
          className="btn btn-danger"
          disabled={pending}
          onClick={() => (!hasLoot || confirm("Добыча ещё не роздана и пропадёт вместе с боем. Закончить?")) && onFinish()}
        >
          Закончить бой
        </button>
      </div>
    </Modal>
  );
}

