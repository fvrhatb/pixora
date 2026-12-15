# Twitch ve Kick girişi

Pixora, ilk platform bağlantısını o anda açık olan oyuncu profiline kaydeder. Yeni bir tarayıcıdaki misafir aynı platform hesabıyla giriş yaptığında eski profiline döner. Geçici misafir profilindeki hamleler o profilde kalır. Bir oyuncu bir Twitch ve bir Kick hesabı bağlayabilir. Sunucu eşleşme için sağlayıcının sabit kullanıcı numarasını kullanır.

## Uygulama kaydı

1. Twitch geliştirici konsolunda **Confidential** türünde bir uygulama kaydet. Yönlendirme adresi için oyun adresinin sonuna `/auth/twitch/callback` ekle. Sunucu, yetkilendirme kodu ve S256 PKCE ile giriş yapar. [Twitch uygulama kaydı](https://dev.twitch.tv/docs/authentication/register-app/) ve [OAuth belgeleri](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/).
2. Kick geliştirici ayarlarında bir uygulama oluştur. Yönlendirme adresi için aynı oyun adresinin sonuna `/auth/kick/callback` ekle. Kullanıcı profili için `user:read` izni verilir. [Kick uygulama kaydı](https://docs.kick.com/getting-started/kick-apps-setup) ve [Kick OAuth 2.1](https://docs.kick.com/getting-started/generating-tokens-oauth2-flow).
3. Çalışan sunucunun ortamına `PUBLIC_ORIGIN`, `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `KICK_CLIENT_ID` ve `KICK_CLIENT_SECRET` tanımla. Yalnızca kullanacağın sağlayıcının kimlik bilgileri yeterli. Gizli anahtarları barındırma hizmetinin sır deposuna veya yerel süreç ortamına gir.
4. Sunucuyu yeniden başlatıp oyunu `PUBLIC_ORIGIN` ile aynı adresten aç. Profilinden platformu seç. Sağlayıcıdaki izin ekranından döndüğünde bağlantı profilde görünür.

Örneğin yerelde `PUBLIC_ORIGIN=http://localhost:3317` için Twitch dönüş adresi `http://localhost:3317/auth/twitch/callback`, Kick dönüş adresi `http://localhost:3317/auth/kick/callback` olur. Sağlayıcıya kayıt sırasında adresleri port, yol ve protokol dahil tam olarak gir. Canlı sunucu için HTTPS kullan. Ters vekil, oyunun Host başlığını iletmeli. Erişim günlüklerini `/auth/*/callback` isteklerinin sorgu dizisini içermeyecek biçimde ayarla.

## Oturum ve kayıtlar

Uygulama kullanıcı numarasını, görüntü adını ve yerel oyuncu numarasını SQLite içinde tutar. Sağlayıcı tokenı yalnızca oyun sunucusunun bellek içi kullanıcı bilgisi isteğinde kullanılır. Giriş isteği on dakika geçerlidir, tarayıcı çerezine ve oyuncuya bağlıdır. Dönüşte bir kez kullanılır. Yasak kararı hem giriş yapan misafire hem döneceği kayıtlı profile uygulanır. Birden fazla sağlayıcı hesabına sahip kişiler için sağlayıcı girişi tek başına kişi başına bir oyun hesabı garantisi sağlamaz.

`node --test test/auth.test.js` yerel HTTP sağlayıcısıyla PKCE, tekrar giriş, çerez, iptal, süre dolması, kullanıcı çakışması, yasak ve veritabanı geri alma kontrollerini çalıştırır. Sağlayıcıların gerçek izin ekranları, kayıtlı uygulama kimlik bilgileriyle denenebilir.
