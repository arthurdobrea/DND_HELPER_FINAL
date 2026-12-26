import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { BackupList, RepairNotice } from "@/components/BackupList";
import { PageHead } from "@/components/PageHead";
import { KEEP, listBackups, repairedFrom } from "@/lib/backup";
import { pageMeta } from "@/lib/meta";

export const metadata: Metadata = pageMeta("Копии данных", "💾");

export default async function BackupPage() {
  await connection();
  const repaired = repairedFrom();
  return (
    <div className="mx-auto w-full max-w-[60rem] p-4 sm:p-6">
      <PageHead title="Копии данных" sub={`Копия делается сама: при запуске сервера, раз в сутки и перед удалением мира. Хранятся последние ${KEEP}, они лежат в папке data/backups.`}>
        <Link href="/worlds" className="btn">К мирам</Link>
      </PageHead>
      {repaired && <RepairNotice from={repaired} />}
      <BackupList list={listBackups()} />
    </div>
  );
}
