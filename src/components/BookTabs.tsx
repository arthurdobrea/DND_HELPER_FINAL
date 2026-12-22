import Link from "next/link";

export function BookTabs({ active }: { active: "read" | "parse" }) {
  return (
    <div className="seg">
      <Link href="/books" data-on={active === "read"} className="min-w-28">Библиотека</Link>
      <Link href="/parser" data-on={active === "parse"} className="min-w-28">Разбор</Link>
    </div>
  );
}
