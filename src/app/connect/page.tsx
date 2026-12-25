import { getCurrentWorld } from "@/lib/world";
import { appHeroes } from "@/lib/heroes";
import Link from "next/link";
import { Crest } from "@/components/Crest";
import { PageHead } from "@/components/PageHead";
import { headers } from "next/headers";
import { connection } from "next/server";
import QRCode from "qrcode";
import type { Metadata } from "next";
import { getAccessKey } from "@/lib/auth";
import { pageMeta } from "@/lib/meta";
import { publicUrl } from "@/lib/public-url";

export const metadata: Metadata = pageMeta("Подключение игроков", "📱");

const isLocal = (host: string) => /^(localhost|127\.|\[::1\])/.test(host);

/** QR со ссылкой на веб-версию приложения игрока: навёл камеру — открылось и подключилось. */
export default async function ConnectPage({ searchParams }: PageProps<"/connect">) {
  await connection();
  const { ip } = await searchParams;
  const host = (await headers()).get("host") ?? "localhost:3000";
  const m = /^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/.exec(host);
  const name = m?.[1] ?? "localhost";
  const port = m?.[2] ?? "3000";
  // ?ip= попадает в QR вместе с ключом доступа: пускаем только адрес сети (буквы, цифры, точки), не любой сайт из чужой ссылки.
  const typed = typeof ip === "string" && /^[\w.-]{1,64}$/.test(ip.trim()) ? ip.trim() : "";
  // IP компа в сети: из LAN_IP (его ставит start.ps1), из ?ip=, иначе из адреса, по которому открыта страница.
  const lan = process.env.LAN_IP?.trim() || typed || (isLocal(name) ? "" : name);
  const key = getAccessKey();
  const q = key ? `?key=${encodeURIComponent(key)}` : "";
  // В облаке (PUBLIC_URL) — постоянный адрес с HTTPS; дома — IP компа в сети и порт.
  const pub = publicUrl();
  const url = pub ? `${pub}/player${q}` : lan ? `http://${lan}:${port}/player${q}` : "";
  const svg = url ? await QRCode.toString(url, { type: "svg", margin: 2 }) : "";

  const world = await getCurrentWorld();
  const players = world ? appHeroes(world.id) : [];

  return (
    <div className="mx-auto w-full max-w-[94rem] p-4 sm:p-6">
      <PageHead title="Подключение игроков" sub="Игрок наводит камеру телефона или планшета, приложение открывается и подключается само." />
      <div className="grid items-start gap-5 md:grid-cols-2">
        {svg ? (
          <div>
            <div className="w-full max-w-80 rounded-[18px] bg-white p-3 [&>svg]:block [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
            <p className="mt-3 text-sm break-all text-muted">{url}</p>
            <p className="mt-2 text-muted">В ссылке лежит ключ доступа, поэтому показывайте код только своим.</p>
          </div>
        ) : (
          <form className="card space-y-3 p-5">
            <h2 className="font-display text-2xl">Нужен адрес компьютера</h2>
            <p className="text-muted">
              Страница открыта как localhost, телефон так не подключится. Выполните в командной строке <code>ipconfig</code> и впишите адрес из строки IPv4.
            </p>
            <label className="block">
              <span className="mb-1 block text-sm text-muted">IP компьютера в сети</span>
              <input name="ip" placeholder="192.168.1.20" className="input w-full" />
            </label>
            <button className="btn btn-primary min-h-11">Показать QR-код</button>
          </form>
        )}
        <section className="card p-5">
          <h2 className="font-display text-2xl">Кто за столом</h2>
          {players.length === 0 && <p className="mt-2 text-muted">Пока никто не подключался. Телефон и компьютер должны быть в одной сети.</p>}
          <ul className="mt-2">
            {players.map((h) => (
              <li key={h.id} className="flex items-center gap-3 py-2">
                <Crest id={h.id} role={h.role} size={40} />
                <Link href={`/heroes/${h.id}`} className="min-w-0 flex-1 truncate font-bold hover:text-accent">{h.name}</Link>
                <span className="flex items-center gap-1.5 text-sm text-muted">
                  <i className="h-2 w-2 rounded-full" style={{ background: h.online ? "#4fd1b0" : "#ff6b5e" }} />
                  {h.online ? "на связи" : "не в сети"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
