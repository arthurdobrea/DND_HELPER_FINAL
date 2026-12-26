"use server";

import { revalidatePath } from "next/cache";
import { forgetRepair, makeBackup, restoreBackup } from "@/lib/backup";
import { notifyWorld } from "@/lib/live";

export async function backupNow() {
  makeBackup("Вручную");
  revalidatePath("/backup");
}

/** Вернуть данные из копии. Ошибка — текст. */
export async function restore(name: string): Promise<string | null> {
  try {
    if (!restoreBackup(String(name))) return "Этой копии уже нет";
  } catch (e) {
    console.error("[backup]", e);
    return `Не получилось: ${e instanceof Error ? e.message : e}`;
  }
  notifyWorld();
  revalidatePath("/", "layout");
  return null;
}

export async function hideRepairNotice() {
  forgetRepair();
  revalidatePath("/", "layout");
}
