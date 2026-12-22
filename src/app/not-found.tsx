import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-xl p-8 pt-16 text-center">
      <h1 className="font-display text-4xl">Здесь ничего нет</h1>
      <p className="mt-2 text-lg text-muted">Страница удалена, или ссылка ведёт в другой мир.</p>
      <Link href="/table" className="btn btn-primary mt-5">На стол мастера</Link>
    </div>
  );
}
