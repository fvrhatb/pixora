# Sezon videosu

Sezon kapanırken sunucu başlangıç tuvalini ve sırayla gerçekleşen hamleleri `renderTimelapse({ pixels, moves, output })` işlevine verir. `output` uzantısız, mutlak bir dosya yoludur. İşlev, yazımı tamamlanan dosyanın yolu ve MIME türünü döndürür.

İş parçacığı en fazla 121 kare oluşturur ve son durumu daha uzun süre gösterir. Uzun sezonlar eşit hamle aralıklarıyla örneklenir. `moves`, `{ x, y, color }` nesnelerinden veya her hamlenin `(x + y * width) * 256 + color` olarak paketlendiği bir `Uint32Array` dizisinden oluşabilir. Başka ölçülerde bir tuval kullanılıyorsa `width` ve `height` de verilir.

Sunucuda FFmpeg varsa MP4 üretir. Program sırasıyla `FFMPEG_PATH`, kurulu `@ffmpeg-installer/ffmpeg`, kurulu `ffmpeg-static` veya sistemin `PATH` değişkenindeki yürütülebilir dosya üzerinden bulunur. FFmpeg çalışmadığında animasyonlu GIF kullanılır. Galeri MP4 için video oynatıcı, GIF için görüntü kullanır.
