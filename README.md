# NEXUS — Kişisel Android Kontrol, Yapay Zekâ ve Otomasyon Platformu

Paket adı: `com.turkae.uygulamam` · minSdk 26 (Android 8.0) · targetSdk 35
Kotlin + Jetpack Compose · yalnızca kişisel kullanım için debug APK.

APK, GitHub Actions ile bulutta derlenir; bilgisayar gerekmez.
Mimari, güvenlik kararları ve her özelliğin gerçek durumu: [docs/NEXUS.md](docs/NEXUS.md)

## APK'yı telefona indirme

1. Telefon tarayıcısında depoyu açın, **Actions** sekmesine girin.
   (Tarayıcıda "Masaüstü sitesi" seçeneğini açmak işi kolaylaştırır.)
2. En üstteki yeşil ✓ işaretli **Debug APK Derle** çalışmasına dokunun.
3. Sayfanın altındaki **Artifacts** bölümünden `uygulamam-debug-N` dosyasına dokunun.
4. İnen ZIP dosyasını açın (Dosyalar uygulaması açabilir), içindeki `app-debug.apk` dosyasına dokunup kurun.
5. İlk kurulumda Android "bilinmeyen kaynaklardan yükleme" izni ister; bunu bir kez açın.

Yeni sürümler eski sürümün **üzerine güncelleme olarak** kurulur (sürüm kodu her derlemede artar,
imza anahtarı aynı kalır). Workflow günlüğündeki **İmza parmak izini göster** adımı SHA-256 değerini
yazar; bu değer değişirse telefondaki uygulamayı bir kez kaldırıp yeniden kurmak gerekir.

## İlk kurulumdan sonra

1. **Ayarlar › İzin merkezi**: her iznin ne için kullanıldığı yazar; yalnızca kullanacağınız özelliklerin izinlerini verin.
2. **Ayarlar › Yapay zekâ** (isteğe bağlı): sağlayıcı olarak **Claude** (ücretli) veya **Gemini** (ücretsiz katmanı var)
   seçin, kendi API anahtarınızı yapıştırıp kaydedin ve yapay zekâ planlamayı açın. Anahtarı istediğiniz zaman
   aynı ekrandan değiştirebilir veya silebilirsiniz. Anahtar olmadan da tüm klasik özellikler ve cihaz içi
   Türkçe komut çözümleyici çalışır.

## Derleme ve testler

Her push'ta: debug APK derlenir → imza parmak izi yazdırılır → APK Artifacts'e yüklenir →
`:core`, `:ai-anthropic`, `:ai-gemini` ve `:app` birim testleri çalışır. Elle başlatmak için:
Actions → **Debug APK Derle** → **Run workflow**.

## Notlar

- Debug imzası kullanılır, özel keystore yoktur.
- Debug imza anahtarını Android Gradle eklentisi otomatik üretir (`ANDROID_USER_HOME/debug.keystore`);
  dosya Actions önbelleğinde (`android-debug-keystore-v2`) tutulur. Önbellek 7 gün kullanılmazsa GitHub siler;
  o durumda yeni anahtar oluşur ve uygulamayı bir kez silip yeniden kurmak gerekir.
- İlk altyapı derlemesindeki (çalışma #1) anahtar önbelleğe kaydedilememişti; o sürüm kuruluysa
  NEXUS'u kurmadan önce bir kez kaldırmak gerekir. Sonraki sürümler güncelleme olarak kurulur.
- Artifact'ler 30 gün saklanır.
- Arayüz yazı tipi: JetBrains Mono (SIL Open Font License, `licenses/JetBrainsMono-OFL.txt`).
