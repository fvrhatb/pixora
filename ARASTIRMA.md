# Pixora için r/place araştırması

**En önemli bulgu** bir yayıncının binlerce kişiye aynı konumu gösterebilmesi kadar, her oyuncunun hangi kareye dokunacağını bilmesi. Bir çizimin ortak hedefe dönüşmesi için doğru renk, konum ve kalan iş tek ekranda görülebilmeli.

Bu çalışma 2017’deki teknik tasarımı, 2022 yayınlarına ilişkin haber ve izlenme analizlerini, 2022 ve 2023’te yayımlanan topluluk çağrılarını ve yorumları karşılaştırıyor. Canlı yayınlar baştan sona izlenmedi. Seçilen yorumlar örnek niteliğinde ve bütün oyuncuların görüşünü temsil etmiyor.

## Yayıncılar oyunu nasıl değiştirdi?

**Elraenn ve xQc**. 2022’de Türkiye bayrağındaki mimari çizimler bozulduğunda Elraenn izleyicilerini onarıma çağırdı. Başka topluluklardan da destek geldi. Aynı sembolü tekrar çizebilmek için bir hedef ve ortak referans gerekiyor. Pixora’da koordinat, renk ve şablon tek bağlantıya sığıyor. Şablon ilerlemesi mevcut tuvalden hesaplandığı için üzeri boyanan bir kare yeniden eksik görünüyor. [ShiftDelete’in olay özeti](https://shiftdelete.net/elraenn-twitch-yayininda-turkiye-bayragina-saldiri-yapildi) ve [TRT Haber’in Türkiye topluluklarına bakışı](https://www.trthaber.com/haber/bilim-teknoloji/redditte-milyonlarin-katilimiyla-piksel-sanati-turk-damgasi-670233.html).

**Kamet0 ve Ibai**. Fransız ve İspanyol yayıncılar aynı alanda kendi takımlarının çizimlerini oluşturmaya çalıştı. Streams Charts, son gün Kamet0 için yaklaşık 420 bin, etkinlikte Elraenn için yaklaşık 168 bin eşzamanlı izleyici bildirdi. Bunlar yayın izlenme rakamları. Pixora’daki çevrimiçi sayacı ise aynı anda oyuna bağlı benzersiz oturumları sayıyor. [Streams Charts’ın yayın analizi](https://streamscharts.com/news/reddit-place-2022-overview).

## Oyuncuların tekrar tekrar karşılaştığı sorunlar

| Gözlem | Tasarım kararı |
| --- | --- |
| [AnketTR tartışmasında](https://www.reddit.com/r/AnketTR/comments/15564xj/) bazı katılımcılar bayrağın genişlemesini durdurmak isterken bazıları hilal ve yıldız için yardım istedi. | Oyuncu sol üstten koordinat giriyor. Paylaşım bağlantısı ekibi aynı noktaya götürüyor. |
| [2022 şablon duyurusunda](https://www.reddit.com/r/Superstonk/comments/tvgykb/) komşularla anlaşılan tasarımlar ve aynı noktaya harcanan emek tartışıldı. [Liège Üniversitesi arşivindeki çalışma](https://orbi.uliege.be/bitstream/2268/328496/1/Jemine%20%282025%29%20It%20falls%20upon%20you%20to%20create%20a%20better%20place%20%28AAM%29.pdf) da görev dağılımını ele aldı. | Sıradaki düğmesi, oyuncu numarasına göre farklı eksik kareler öneriyor. Çakışma yine mümkün. Aynı renge tekrar basmak bekleme süresini başlatmıyor. |
| [2023 değerlendirmesinde](https://www.reddit.com/r/polls/comments/159mzsf/) bazı oyuncular küçük gruplarla çalışmayı ve ittifakları keyifli buldu. Bazıları da botlardan ve bir anda kaybolan çizimlerden yakındı. | Her hamleyi oyuncu onaylıyor. Sunucu bekleme süresini denetliyor. Geçmiş, son 1.000 hamle içinde önceki bir duruma bakıp PNG almayı sağlıyor. |
| [Toplulukların işbirliğini aktaran haberde](https://www.washingtonpost.com/technology/2022/04/04/reddit-place-internet-communities/) grupların Discord’da anlaşmalar yaptığı anlatılıyor. | Harici sohbetlerde paylaşılabilen şablon bağlantısı kullanıldı. Bir grubun hedefi diğer oyuncuların ekranını kaplamıyor. |

Oyuncuların bot iddialarından bot oranı çıkarmadım. Çerezle tanımlanan misafir oturumu farklı tarayıcılar üzerinden çoğaltılabilir. Büyük bir etkinlik için kimlik doğrulama, kötüye kullanım denetimi, moderasyon ve yük testi gerekir.

## Küçük grup için tempo

Reddit’in [2022 değerlendirmesi](https://redditinc.com/news/the-day-redditors-broke-the-internet-again) kişi başı beş dakikalık aralıkla 160 milyondan fazla kare yerleştirildiğini bildiriyor. [Teknik yazıları](https://redditinc.com/news/how-we-built-rplace) ise sunucunun zaman denetimini ve güncellemeleri bağlı istemcilere iletmeyi açıklıyor.

Pixora için 300 × 150 kare, tek hamle başına 5 saniye ve süre sınırı olmayan bir dünya seçtim. Örneğin 40 karelik kalbi dört kişi, hiç çakışmadan ve ilk hamleyi hemen yaparak 10 turda tamamlayabilir. Arada 9 bekleme bulunduğundan teorik alt sınır 45 saniye. Beş dakikalık beklemede aynı desen 45 dakika alırdı. Bunlar oyun ayarlarını açıklayan hesaplar. Gerçek oturumlarda çizim süresi ölçülmedi.

İlk dünya tamamen düzenlenebilir özgün bir piksel resmiyle başlar. Açılış çizimlerinin sahibi yoktur. Boş bir dünya başlatmak için [çalıştırma rehberindeki](README.md) ayarlar kullanılabilir.
