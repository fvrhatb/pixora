# Dünya Savaşı haritası

Kıyılar ve büyük göller, Natural Earth 1:110m fiziki katmanlarından türetildi. Açık kaynak veriler kamu malıdır. [Natural Earth kullanım koşulları](https://www.naturalearthdata.com/about/terms-of-use/) · [Kara yüzeyleri](https://github.com/nvkelso/natural-earth-vector/blob/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_110m_land.geojson) · [Göller](https://github.com/nvkelso/natural-earth-vector/blob/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_110m_lakes.geojson)

Kıyıları 300 × 150 kareye aktarırken enlemleri kutuplara doğru sıkıştırdım. Her karenin 3 × 3 örnek noktası arasından çoğunluğa göre karar verildi. Sadece bu ölçekte görülebilen adalar ve göller maskede yer alıyor. Maskenin her satırı, kara parçalarının başlangıç sütununu ve uzunluğunu saklıyor. Yeni bir tuval hazırlanırken sunucu hazır maskeyi kullanır ve dış kaynağa bağlanmaz.

Renkler, sıradağlar, iklim geçişleri, pusula ve tekneler oyuna özel çizim. Sıradağ ve iklim renkleri yaklaşık konumları gösteriyor. Oyuncular bütün kara karelerini ele geçirebilir. Göller, okyanuslar ve su üstündeki çizimler su sayılır. Her kara karesi puanda aynı ağırlığa sahiptir.
