# Pixora

Pixora, tarayıcıda oynanan gerçek zamanlı bir piksel oyunu. **Klasik Tuval** modunda herkes aynı resme birer piksel ekler. **Dünya Savaşı** modunda klanlar 72 saat boyunca dünya haritasında toprak kazanmak için yarışır.

| Klasik Tuval | Dünya Savaşı |
| --- | --- |
| ![Ortak çizim alanı ve renk paleti](docs/klasik-tuval.png) | ![Klanların bölge kazandığı piksel haritası](docs/dunya-savasi.png) |

## Hızlı başlangıç

Node.js 24 veya daha yeni bir sürüm gerekir. SQLite, Node.js ile birlikte gelir.

```sh
git clone https://github.com/fvrhatb/pixora.git
cd pixora
npm ci
npm start
```

Tarayıcıdan [Pixora’yı aç](http://127.0.0.1:3317). Sunucuyu Ctrl+C ile durdurabilirsin. Sonraki açılışta `npm start` komutu kayıtlı oyunu yükler. FFmpeg bulunamazsa sezon videosu animasyonlu GIF olarak oluşturulur.

## Nasıl oynanır?

**[Klasik Tuval](http://127.0.0.1:3317/?mode=classic)** üzerinde bir kare seç, rengi belirle ve **Piksel koy** düğmesine bas. Damlalıkla herhangi bir rengi alabilirsin. 300 × 150 karelik tuval 3, 10, 25, 50 ve 100 eşzamanlı oyuncuda genişler. Sağ ve alt kenarlarda boş alan açılır. Tuval sezon içinde küçülmez.

**[Dünya Savaşı](http://127.0.0.1:3317/?mode=world)** için bir klana katıl veya kendi klanını kur. Haritadaki 12.943 kara karesinden birini seçip **Fethet** düğmesine bas. Her kare bir puandır. Rakibin karesini aldığında puan el değiştirir. Klan liderleri ittifak teklif edebilir. Kabul edildiğinde iki klanın da toprakları birbirine karşı korunur. Sezon sonunda en çok kareyi elinde tutan klan kazanır. [Haritanın hazırlanışı ve veri kaynakları](ATLAS.md).

İki modun çizimleri, geçmişi ve sıralaması ayrıdır. Profil, klan, ittifaklar, hamle bekleme süresi ve 72 saatlik sezon saati ortaktır. Sayaçtan **Sezon galerisi** açılır. Sezon bitince son tuval, sıralama ve [hızlandırılmış video](MEDIA.md) kaydedilir. Klasik modun sezon birincisi en çok geçerli hamleyi yapan oyuncudur. Eşitlikte önce oluşturulan hesap veya klan önde görünür.

Tekerlekle veya iki parmakla yakınlaş. Sürükleyerek gez. Kareye tekrar dokunarak son oyuncuyu gör. **Geçmiş** ile son 1.000 hamleyi oynat ve istediğin karede PNG indir. Araçlar masaüstünde sol kenarda, telefonda menü düğmesindedir.

Klavye ile ok tuşları konumu değiştirir. Enter boyar, I renk alır, + ve − yakınlaştırmayı değiştirir. 0 ortalar, F tam ekranı açar, Esc seçimi kaldırır.

## Aynı ağda birlikte oyna

Güvendiğin bir yerel ağda `npm run lan` çalıştır. Sunucu tüm IPv4 arabirimlerini dinler. Terminalde yazan yerel ağ adresini kendi tarayıcında ve arkadaşlarının cihazlarında aç. 127.0.0.1 her zaman bağlantıyı açan cihazı gösterir. Gerekirse Windows güvenlik duvarında yalnızca özel ağa izin ver. Ortak tuval 3318 numaralı portu ve ayrı bir kayıt dosyasını kullanır.

- **Şablonlar** menüsünde hazır bir desen veya kendi PNG, WebP ya da JPG dosyanı seç. Görsel tarayıcıda en çok 32 × 32 kareye ve oyun renklerine uyarlanır.
- **Paylaş** seçilen karenin koordinatlarını, rengini ve varsa küçük şablonu bağlantıya ekler. Bağlantıyı görenler şablonu okuyabilir. Asıl dosya sunucuya yüklenmez.
- **Sıradaki** eksik bir kareyi seçer. Oyuncuların aynı konuma yığılmasını azaltmak için öneri oyuncu numarasına göre değişir. Hareket eden halkalar diğer oyuncuların hamlelerini gösterir.

## Klanla yayın yap

1. **Klanlar** üzerinden ad, etiket, amblem ve renk seç. Üyeler listesinden liderliği devredebilir ve üye çıkarabilirsin. Renkler tek bir klana ayrılır. Aynı anda en çok 37 farklı klan rengi kullanılabilir.
2. **Yayıncı araçları** içindeki davet bağlantısını paylaş. Bağlantının başında 127.0.0.1 varsa yalnızca kendi bilgisayarında açılır. Başka cihazlar için oyunu önce ağ adresi veya internet adresiyle aç.
3. Bir konum seç. Klasik modda istersen şablon aç. Lider olarak süre seçip **Baskın başlat** düğmesine dokun. Klan üyeleri sayaçtan göreve katılır. Sunucu beş dakika boyunca şablonun eksik karelerinden veya hedefin çevresindeki 11 × 11 kareden farklı görevler dağıtır. Her hamleyi oyuncunun kendisi onaylar.
4. **OBS tarayıcı kaynağı** bağlantısını OBS’ye tarayıcı kaynağı olarak ekle. 460 × 540 piksel başlangıç boyutu uygundur. Şeffaf katman, klan puanını ve süreyi gösterir. [Klasik genel görünüm](http://127.0.0.1:3317/obs.html?mode=classic) ve [Dünya Savaşı görünümü](http://127.0.0.1:3317/obs.html?mode=world) klansız da çalışır.
5. **Bölge savunması** ile seçili konum çevresini takip et. Başka oyuncuların senin veya klanının karelerini değiştirmesi de bildirilir. Bu bildirimler ilgili mod bir sekmede açıkken çalışır. **Isı haritası** mevcut sezonda sık değişen kareleri gösterir.

## Yönetim ve giriş

Profilini açıp **Yönetici paneli** düğmesine bas. İlk açılışta sunucu özel anahtarı bu klasördeki `data/admin.key` dosyasına yazar. Ağ modunda `data/lan.admin.key` kullanılır. Anahtarı oyuncularla paylaşma. Özel bir `DB_PATH` kullanıyorsan anahtar kayıt klasöründeki ilgili `*.admin.key` dosyasındadır. İstersen en az 16 karakterlik `ADMIN_KEY` tanımlayabilirsin.

Başkasının boyadığı bir kareyi seçip bayrak simgesiyle şikâyet oluşturabilirsin. Yönetici son hamleyi geri alabilir, oyuncu yasaklayabilir, yasağı kaldırabilir ve işlem geçmişini inceleyebilir. Dondurma her iki modda da yeni hamleleri durdurur, sezon saati devam eder. Sezonu erken bitirmek için iki adımlı onay gerekir.

[Twitch ve Kick kurulumu](AUTH.md) · [İnternet sunucusu, Docker ve HTTPS](DEPLOY.md)

## Ayarlar

| Ortam değişkeni | Varsayılan | İşlev |
| --- | --- | --- |
| PORT | 3317 veya ağ modunda 3318 | HTTP portu |
| HOST | 127.0.0.1 veya ağ modunda 0.0.0.0 | Dinleme adresi |
| COOLDOWN_MS | 5000 | Hamle aralığı, en az 1000 milisaniye |
| DB_PATH | data/park.db veya data/lan.db | SQLite dosyası |
| BLANK | 0 | 1 ise ilk açılışta beyaz tuval oluşturur. Var olan kaydı değiştirmez. |

Boş tuval ve farklı bir kayıt için yeni bir PowerShell penceresinde çalıştır.

```powershell
$env:BLANK = '1'
$env:DB_PATH = 'data/bos.db'
$env:PORT = '3319'
npm.cmd start
```

## İşletim ve sınırlar

- Tek Node süreci, yerleşik SQLite ve sunucudan tarayıcıya olay akışı (SSE) kullanılır. Bir kayıt dosyasını aynı anda tek süreçle aç. Yedek almak için sunucuyu durdurup data klasörünü kopyala.
- Kayıt, başlangıç tuvalini ve tüm hamleleri tutar. Sunucu açılışta hamleleri uygular. Geçmiş ekranı son 1.000 hamleyi gösterir.
- Oyuncu kimliği tarayıcı çerezine bağlıdır. Çerezi silmek, farklı bir adres, tarayıcı veya cihaz kullanmak yeni oturum oluşturabilir. Kullanıcı adı değişiklikleri geçmişte de görünür.
- IP başına dakikada 25 yeni oturum ve 300 yazma isteği sınırı vardır. Aynı ağ geçidini paylaşan kalabalık gruplarda bu sınırlar etkili olabilir. Misafir çerezleri çoklu hesabı tümüyle engellemez. Twitch veya Kick uygulaması bağlandıktan sonra `VERIFIED_ONLY=1` ile yalnızca doğrulanmış oyunculara hamle izni verilebilir.
- İnternete açık bir etkinlik için kullanıcı doğrulaması, içerik moderasyonu ve hedeflenen yükte deneme gerekir. Ters vekil kullanıyorsan Host başlığını koru, SSE yanıtlarını tamponlama ve kayıt klasörüne kalıcı disk bağla.
- `npm test` geçici verilerle sunucu, modlar, OAuth, sezonlar, video, moderasyon ve kayıt testlerini çalıştırır. `node bench.js` yerel bir bellek veritabanında 100 oturum ve 2.000 hamle teslimini ölçer.

[Oyuncu ve yayıncı araştırması](ARASTIRMA.md) · [DM Sans yazı tipi lisansı](public/LICENSE)
