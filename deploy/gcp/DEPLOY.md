# Деплой DnD Helper в Google Cloud

Схема: одна виртуальная машина Compute Engine, на ней Docker Compose — приложение, Caddy (HTTPS) и переводчик.
Почему машина, а не Cloud Run: база — SQLite-файл, рядом лежат PDF-книги, карты и файлы героев, а живая связь идёт
по WebSocket. На Cloud Run диск не сохраняется между перезапусками, поэтому для этого приложения машина проще и надёжнее.

Ориентир по цене (Варшава, europe-central2): e2-medium (2 vCPU, 4 ГБ) ≈ 30 $/мес, e2-small (2 ГБ, без переводчика) ≈ 15 $/мес,
плюс диск 30 ГБ ≈ 3 $ и внешний IP ≈ 3–4 $. Точнее — в калькуляторе Google Cloud.

## 1. Один раз: машина

В Cloud Shell (кнопка `>_` в консоли) или в локальном `gcloud`:

```bash
gcloud config set project <ID_ПРОЕКТА>
REGION=europe-central2; ZONE=europe-central2-a

# Постоянный внешний IP
gcloud compute addresses create dnd-ip --region=$REGION
gcloud compute addresses describe dnd-ip --region=$REGION --format='value(address)'   # запомните IP

# Машина с Debian 12 и диском 30 ГБ
gcloud compute instances create dnd-helper --zone=$ZONE --machine-type=e2-medium \
  --image-family=debian-12 --image-project=debian-cloud --boot-disk-size=30GB --boot-disk-type=pd-balanced \
  --address=dnd-ip --tags=http-server,https-server

# Порты 80/443 (если правил ещё нет в проекте)
gcloud compute firewall-rules create allow-http-https --allow=tcp:80,tcp:443 --target-tags=http-server,https-server
```

## 2. Один раз: Docker и код на машине

```bash
gcloud compute ssh dnd-helper --zone=$ZONE
# дальше — уже на машине
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker
sudo apt-get install -y git unzip gh
gh auth login                       # вход в GitHub (репозиторий приватный)
gh repo clone arthurdobrea/DND_HELPER_FINAL dnd && cd dnd/deploy/gcp
cp .env.example .env && nano .env   # DOMAIN, ACCESS_KEY, GEMINI_API_KEY
```

**Домен.** Свой домен: A-запись на IP машины. Без домена: `DOMAIN=<IP через дефисы>.sslip.io`, например `34-89-12-34.sslip.io` —
сертификат HTTPS выдастся и на такой адрес.

**Ключ входа** — длинный случайный: `openssl rand -hex 24`. Сайт смотрит в интернет, `changeme` не подойдёт.

## 3. Перенос ваших данных с компьютера

На компьютере (PowerShell, из папки проекта), пока локальный сервер остановлен:

```powershell
gcloud compute scp --recurse --zone europe-central2-a .\data dnd-helper:~/dnd/deploy/gcp/
```

Переезжают база (миры, NPC, герои, кузница, заготовки), PDF-книги, карты и файлы героев игроков.

## 4. Запуск

```bash
cd ~/dnd/deploy/gcp
./update-player.sh                  # веб-сборка приложения игрока в data/player
docker compose up -d --build        # первый раз — несколько минут
docker compose logs -f app          # проверить, что поднялось
```

Сайт: `https://<DOMAIN>`. Страница «📱 Подключение» покажет QR с постоянным адресом — он работает из любой сети, не только дома.

## 5. Обновление после изменений в репозитории

```bash
cd ~/dnd && git pull && cd deploy/gcp && ./update-player.sh && docker compose up -d --build
```

## 6. Резервные копии

```bash
gcloud storage buckets create gs://<имя-корзины> --location=europe-central2   # один раз, имя — в BACKUP_BUCKET в .env
chmod +x backup.sh && ./backup.sh                                              # проверить вручную
(crontab -l 2>/dev/null; echo "30 4 * * * $HOME/dnd/deploy/gcp/backup.sh >> $HOME/backup.log 2>&1") | crontab -
```

У сервисного аккаунта машины должен быть доступ на запись в корзину (роль Storage Object Admin на корзину).

## Для приложения игрока

- Адрес сервера: `https://<DOMAIN>`, ключ — в заголовке `x-dnd-key`, как дома.
- WebSocket в облаке — `wss://<DOMAIN>/live?hero=…&key=…&client=…` (тот же протокол, что на порту 3001).
  Подсказка приходит в `GET /api/sync/hello`: `{"app":"dnd-helper","ws":{"url":"wss://…/live"}}`; дома там `{"ws":{"port":3001}}`.
