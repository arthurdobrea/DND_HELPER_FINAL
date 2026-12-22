import { BookTabs } from "@/components/BookTabs";
import { PageHead } from "@/components/PageHead";
import { Ico } from "@/components/Ico";
import Link from "next/link";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireWorld, worldEntries } from "@/lib/world";
import { UploadBook } from "@/components/UploadBook";
import { BookActions } from "@/components/BookActions";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/meta";

function formatSize(bytes: number) {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} МБ` : `${Math.ceil(bytes / 1024)} КБ`;
}

export const metadata: Metadata = pageMeta("Книги", "📚");

/** Цвет обложки держится за id книги. */
const COVERS = ["#8c1f3f", "#1f5f55", "#3d3a86", "#8a4b1e", "#5a2a6b", "#2b5a7c"];

export default async function BooksPage() {
  await connection();
  const world = await requireWorld();
  const books = getDb().select().from(schema.books).orderBy(desc(schema.books.createdAt)).all();
  // Книги общие для всех миров, а закладки считаем только текущего.
  const counts = new Map<number, number>();
  for (const e of worldEntries(world.id, "page")) if (e.bookId) counts.set(e.bookId, (counts.get(e.bookId) ?? 0) + 1);

  return (
    <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
      <PageHead title="Книги" sub="Библиотека общая для всех миров, закладки на страницы у каждого мира свои.">
        <BookTabs active="read" />
      </PageHead>
      <UploadBook />

      {books.length === 0 ? (
        <p className="mt-6 text-muted">Загрузите PDF книги, чтобы делать по ней закладки.</p>
      ) : (
        <div className="mt-6 grid gap-6 [grid-template-columns:repeat(auto-fill,minmax(9.5rem,1fr))]">
          {books.map((b) => (
            <article key={b.id}>
              <Link
                href={`/books/${b.id}`}
                className="flex aspect-[3/4.1] flex-col rounded-l-[5px] rounded-r-xl p-4 pl-6 text-white shadow-[inset_12px_0_0_#0003,inset_14px_0_0_#fff2,0_10px_22px_#0006] transition-transform hover:-translate-y-1"
                style={{ backgroundColor: COVERS[b.id % COVERS.length] }}
              >
                <b className="line-clamp-5 font-display text-2xl leading-tight break-words">{b.title}</b>
                <Ico n="book" size={24} className="mt-auto" />
              </Link>
              <div className="mt-2 flex items-center gap-1">
                <p className="min-w-0 flex-1 text-sm leading-tight text-muted">
                  закладок: {counts.get(b.id) ?? 0}
                  <br />
                  {formatSize(b.sizeBytes)}
                </p>
                <BookActions id={b.id} title={b.title} />
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
