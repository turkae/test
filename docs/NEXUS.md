# NEXUS — Mimari ve Özellik Durumu

## Modüller

| Modül | Tür | İçerik |
|---|---|---|
| `core` | Saf Kotlin/JVM | Adım, koşul ve tetikleyici modeli (kotlinx.serialization), otomasyon motoru, plan doğrulayıcı, Türkçe komut çözümleyici, zamanlama hesapları, yapay zekâ sağlayıcı arayüzü ve istem (prompt) |
| `ai-anthropic` | Saf Kotlin/JVM | `AiPlanProvider` uygulaması: resmi Anthropic Java SDK ile Claude |
| `ai-gemini` | Saf Kotlin/JVM | `AiPlanProvider` uygulaması: Google Gemini REST API (`generateContent`, anahtar `x-goog-api-key` başlığında), ek bağımlılık yok |
| `app` | Android | Compose arayüzü (MVVM), Room + DataStore, WorkManager/AlarmManager, erişilebilirlik hizmeti, bildirim dinleyici, izin merkezi, hızlı ayar kutucuğu, kısayollar |

`core` Android'e bağımlı değildir; motor, çözümleyici ve doğrulayıcı JVM üzerinde birim testleriyle doğrulanır.
Bağımlılıklar `AppContainer` içinde elle kurulur (ek DI kütüphanesi yok).

## Önemli kararlar

- **Sağlayıcı seçimi:** Ayarlar'dan Claude veya Gemini seçilir; her sağlayıcının anahtarı ayrı saklanır ve istendiğinde değiştirilir/silinir.
- **Yapay zekâ asla doğrudan çalıştırmaz.** Claude/Gemini yalnızca JSON yanıtı (`answer`) ve adım planı önerir. Plan; izinli adım
  türleri, sayı sınırları, paket adı biçimi ve yalnızca `https` bağlantılar açısından `PlanValidator` ile
  doğrulanır ve kullanıcıya gösterilir. Cihazda değişiklik yapan planlar ancak kullanıcı „Çalıştır”a dokununca,
  hassas adımlar (dokunma, yazma, bağlantı açma, ekran kilidi) ise ek onay penceresinden sonra çalışır.
  Yalnızca bilgi okuyan planlar (`PlanValidator.isReadOnly`: durum raporu, konum, bekleme) ek dokunuş gerekmeden çalışır.
- **Komut ekranı bir sohbettir:** her komutun yapay zekâ yanıtı, planı ve her adımın gerçek sonucu (durum özeti,
  konum/adres, ekrandan okunan yazılar, hata nedeni) NEXUS ekranında tam metin olarak gösterilir; seçilip kopyalanabilir.
  Yapay zekâya bilgi soruları doğrudan yanıtlanır ve kullanıcı istemedikçe başka uygulama açılmaz.
  Takip soruları için önceki komutlar ve yanıtlar gönderilir; cihazdan okunan sonuçlar (konum dahil) gönderilmez.
- **API anahtarı koda gömülmez.** Kullanıcı kendi anahtarını girer; anahtar Android Keystore'daki
  AES-256-GCM anahtarıyla şifrelenip yalnızca cihazda saklanır.
- **Yapay zekâya giden veri:** komut metni, aynı sohbetteki önceki komut/yanıtlar, cihazın tarih-saati ve otomasyon adları.
  Uygulama adları cihazda eşleştirilir.
- **Konum:** yalnızca „Konumumu bul” adımı çalışırken, uygulama açıkken bir kez okunur (LocationManager; arka plan konumu
  izni istenmez). İzin, adım ilk kullanıldığında komut ekranından istenir.
- **Claude için sunucu tarafı yedek model (fallback) etkin:** birincil model kullanılamazsa istek otomatik olarak yedek modele yönlendirilir.
- **Erişilebilirlik hizmeti** yalnızca kullanıcının oluşturduğu/onayladığı adımları uygular; parola alanlarını
  okumaz ve bu alanlara yazmaz; ekran içeriğini saklamaz veya göndermez.
- **Kalıcı arka plan hizmeti yok.** Zaman tetikleyicileri AlarmManager, pil/şarj/ağ değişimleri sistem olayları +
  15 dakikalık WorkManager kontrolü, uygulama açılışı erişilebilirlik olayları, bildirimler bildirim dinleyicisiyle algılanır.
  Tetiklenen otomasyon, hızlandırılmış (expedited) WorkManager işi olarak çalışır.
- **Acil durdurma:** Ayarlar'daki "Tüm tetikleyicileri durdur" anahtarı tüm alarmları iptal eder.
- **Doğrulama:** Adımlar mümkün olduğunda sonucu geri okur (ör. ses seviyesi, zil modu, ön plandaki uygulama).
  Doğrulanamayan sonuçlar geçmişte "DOĞRULANAMADI" olarak, başarısızlar gerçek hata nedeniyle gösterilir.
- **Merkezi hata yönetimi:** `NexusLog` (Room'da sınırlı kayıt), `CrashHandler` (bir sonraki açılışta raporlanır),
  motor seviyesinde her adım için hata kodu.
- **Arayüz dili:** tüm metinler `res/values/strings.xml` içinde; başka bir dil için `values-xx/strings.xml` eklemek yeterlidir.

## Özellik durumu

Durum etiketleri:
1. **Tamamlandı ve test edildi** — kod yazıldı, otomatik testlerle doğrulandı.
2. **Geliştirildi ancak gerçek cihaz testi gerekiyor** — kod yazıldı ve derlendi; Android cihazda denenmedi.
3. **Android kısıtlaması nedeniyle sınırlı** — normal uygulama izinleriyle tam olarak yapılamıyor; NEXUS bunu açıkça gösterir.
4. **Henüz geliştirilmedi**

| Özellik | Durum | Not |
|---|---|---|
| Otomasyon motoru (koşul, tekrar, gecikme, zaman aşımı, hata politikası, alternatif adımlar, iç içe otomasyon, duraklat/devam/durdur) | 1 | `AutomationEngineTest` |
| Türkçe komut çözümleyici (cihaz içi) | 1 | `CommandParserTest` |
| Plan doğrulayıcı, JSON içe/dışa aktarma biçimi | 1 | `ValidationAndJsonTest` |
| Adım kataloğu ve izin eşlemesi | 1 | `StepCatalogTest` (app birim testi) |
| Claude plan sağlayıcısı | 2 | Derleniyor; gerçek anahtarla istek denenmedi |
| Gemini plan sağlayıcısı (istek/yanıt/hata çözümleme, model listesi) | 1 + 2 | Ayrıştırma ve hata eşlemesi `GeminiPlanProviderTest` ile test edildi; gerçek Google sunucusuna istek denenmedi |
| Pano (saat, pil, ağ, hızlı kontroller, kaydırıcılar, favoriler, son çalıştırmalar, sağlık, izinler, bildirimler) | 2 | |
| Pano düzenini özelleştirme (sıralama, gizleme) | 2 | |
| Ses, zil modu, rahatsız etmeyin, fener | 2 | Rahatsız etmeyin ve sessiz mod için izin gerekir |
| Parlaklık, ekran zaman aşımı, otomatik döndürme | 2 | "Sistem ayarlarını değiştirme" izni gerekir |
| Otomasyon listesi: çalıştır, favori, kopyala, sırala, sil, JSON içe/dışa aktar | 2 | İçe aktarılan tetikleyiciler kapalı gelir |
| Otomasyon düzenleyici (adımlar, koşullar, tekrar, gecikme, zaman aşımı, alternatifler, tetikleyiciler, simge, renk, anahtar kelimeler) | 2 | |
| Çalıştırma geçmişi (adım adım sonuç) | 2 | |
| Komut merkezi (sohbet görünümü, yazılı + sesli komut, yapay zekâ yanıtı, plan önizleme, adım sonuçlarını ekranda gösterme, kopyalama, otomasyon olarak kaydetme) | 2 | Sesli komut cihazın konuşma tanıma hizmetini kullanır |
| Konumumu bul (adres + koordinat, haritada göster) | 2 | Konum izni ve açık konum hizmeti gerekir; adres için Geocoder (internet) gerekir |
| Erişilebilirlik: metne/görünüme dokunma, yazma, kaydırma, gezinme, metin/uygulama bekleme | 2 | |
| Ekran denetleyici | 2 | |
| Ekran görüntüsü ve ekran kilitleme adımı | 3 | Yalnızca Android 9+ (erişilebilirlik genel işlemleri) |
| Tetikleyiciler: zaman, pil, şarj, ağ, uygulama açılışı, bildirim | 2 | Pil/ağ tetikleyicileri birkaç dakika gecikebilir; üretici pil kısıtlamaları etkileyebilir |
| Bildirim merkezi (varsayılan: içeriksiz kayıt, saklama süresi, uygulamaya göre sayım) | 2 | |
| İzin merkezi | 2 | |
| Uygulamalar ekranı (açma, uygulama bilgisi, son kullanılanlar) | 2 | Kullanım verisi için "Kullanım erişimi" gerekir |
| Hızlı ayar kutucuğu ve uygulama kısayolları | 2 | Kutucuk ilk favori otomasyonu çalıştırır |
| Cihaz bilgileri, bellek ve depolama göstergeleri | 2 | |
| Wi-Fi, Bluetooth, uçak modu, mobil veri, NFC açma/kapama | 3 | Android 10+ normal uygulamalara izin vermez; ilgili sistem paneli açılır |
| Sistem karanlık modunu değiştirme | 3 | Ayar ekranı açılır |
| Başka uygulamaları zorla kapatma, RAM temizleme, arka plan süreçlerini yönetme | 3 | Normal uygulamalara izin verilmez; uygulama bilgisi ekranı açılır |
| Claude ve Gemini dışındaki yapay zekâ sağlayıcıları | 4 | Arayüz (`AiPlanProvider`) hazır |
| Ana ekran widget'ı, yüzen düğme (overlay) | 4 | |
| Konum tabanlı tetikleyiciler | 4 | Ek konum izni gerektireceği için bilinçli olarak eklenmedi |
| İngilizce arayüz | 4 | Altyapı hazır (`values-en/strings.xml` eklenmesi yeterli) |
