# Pixora sunucu kurulumu

Docker Compose, Node.js 24 ve FFmpeg içeren tek bir oyun süreci başlatır. Kayıt veritabanı, sezon videoları ve otomatik üretilen yönetici anahtarı `park-data` adlı kalıcı birimdedir. Docker imajına bu dosyalar ve OAuth sırları girmez.

## Yerel Docker kurulumu

```sh
docker compose up --build -d
docker compose ps
```

[Oyunu aç](http://127.0.0.1:3317). Konteyner varsayılan olarak ana makinenin yalnızca yerel arabirimine bağlanır. Durum denetiminin HTTP 200 döndürdüğünü görmek için `http://127.0.0.1:3317/healthz` adresini aç.

Sunucuyu durdurduktan sonra veritabanını, videoları ve gerekiyorsa anahtarı güvenilir bir konuma yedekle. Compose ile yeniden kurulumda aynı proje adını ve birimi kullan. `docker compose down -v` birimi ve içindeki kayıtları siler. Hazır bir klasörü bağlarsan Node kullanıcısına o klasörde yazma izni ver. Resmî Node imajında bu kullanıcının kimliği 1000’dir.

Yönetici sayfasında bir anahtar istenirse, `ADMIN_KEY` ayarı boş bırakıldığında anahtar birimde saklanan `/data/admin.key` dosyasından okunabilir. Yerel yönetim terminalinde dosyayı `docker compose exec game cat /data/admin.key` komutuyla görüntüle. Anahtarı yalnızca yetkili kişilerle paylaş.

## HTTPS ile internete açma

Sana ait bir alan adının DNS kayıtlarını sunucuya yönlendir. Oyun proje klasöründen okuyabileceğin özel bir ortam dosyasında bu değerleri tanımla ve dosyayı sürüm takibine ekleme.

```dotenv
PUBLIC_ORIGIN=https://oyun.example.com
TRUST_PROXY=1
VERIFIED_ONLY=0
```

```sh
docker compose --env-file /gizli/pixora.env up --build -d
```

Ana makinede çalışan Caddy’de örnek yapılandırma. Caddy’nin 80 ve 443 portları dışarıdan erişilebilir olmalı. Oyun portu yerel arabirimde kalır.

```caddyfile
oyun.example.com {
	reverse_proxy 127.0.0.1:3317 {
		header_up X-Real-IP {http.request.remote.host}
		flush_interval -1
	}
}
```

`TRUST_PROXY=1` ayarını, oyun portuna sadece tek bir güvenilir ters vekil erişip `X-Real-IP` başlığını kendi gördüğü istemci adresiyle değiştirdiğinde kullan. Caddy tarafından aktarılan özgün `Host` başlığını koru. Doğrudan bağlantıda veya başlığı doğrulanmamış bir vekil arkasında bu ayarı kapalı tut. Sunucudan tarayıcıya hamle akışında tamponlama gecikme yaratır. [Caddy ters vekil belgesi](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)

TLS üzerinden oyun sayfası, `/healthz`, piksel yerleştirme ve ikinci bir tarayıcıdaki canlı güncellemeyi doğrula.

### Twitch ve Kick

Ortam dosyasına kendi OAuth uygulama bilgilerini `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `KICK_CLIENT_ID` ve `KICK_CLIENT_SECRET` adlarıyla gir. Sağlayıcıdan birini kullanıyorsan o sağlayıcının iki değeri yeterli. Sağlayıcı panellerinde `PUBLIC_ORIGIN` ile tam eşleşen geri dönüş adreslerini kaydet.

- Twitch için `https://oyun.example.com/auth/twitch/callback`
- Kick için `https://oyun.example.com/auth/kick/callback`

İnternet üzerinden doğrulanmış hesaplarla katılım istiyorsan, önce en az bir sağlayıcının girişini gerçek hesabınla dene. Sonra `VERIFIED_ONLY=1` yapıp konteyneri yeniden oluştur. Ayrıntılar [OAuth kurulum dosyasında](AUTH.md).

## Yerel yük denemesi

```sh
node bench.js
```

Komut bellek içi veritabanıyla geçici bir yerel port açar. 100 ayrı oturum, 20 hamle ve 2.000 hamle teslimini denetler. p50, p95 ve p99, hamle isteğinin Node test istemcisinde başladığı andan ilgili SSE olayı çözümlenene kadar ölçülür. Ölçüm dönen HTTP yanıtını, veritabanı yazımını ve SSE olaylarını birlikte çalıştırır. Yerel test gecikmeleri ağ, TLS veya üretim diski için ölçüm sağlamaz.

Bu dağıtım tek yazıcı süreç ve SQLite kullanır. Aynı kayıt birimini birden fazla oyun sürecine bağlama. Her bağlı tarayıcı bir açık akış tutar. İnternet etkinliği kapasitesini planlarken gerçekçi bağlantı sayısı, sürekli hamle trafiği, yavaş istemciler, disk kullanımı ve video üretimi aynı barındırma ortamında ölçülmelidir. Birden fazla oyun kopyasına ölçeklemek ortak hamle sırası, paylaşılan kayıt ve bağlı sunuculara olay dağıtımı gerektirir.
