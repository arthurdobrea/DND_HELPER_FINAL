"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Окно поверх страницы (нативный dialog: Esc и фокус работают сами). */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      // В режиме разработки React монтирует окно дважды: запоздавший close от первого раза пропускаем
      onClose={() => !ref.current?.open && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label={title}
      className="mx-auto mt-[9vh] max-h-[84vh] w-[min(38rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-panel p-0 text-text shadow-2xl backdrop:bg-black/70"
    >
      <div className="p-5">{children}</div>
    </dialog>
  );
}
