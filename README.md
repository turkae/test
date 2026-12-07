# Uygulamam

Yalnızca kişisel kullanım için Android uygulaması. APK, GitHub Actions ile bulutta derlenir; bilgisayar gerekmez.

## APK'yı telefona indirme

1. Telefon tarayıcısında depoyu açın, **Actions** sekmesine girin.
   (Tarayıcıda "Masaüstü sitesi" seçeneğini açmak işi kolaylaştırır.)
2. En üstteki yeşil ✓ işaretli **Debug APK Derle** çalışmasına dokunun.
3. Sayfanın altındaki **Artifacts** bölümünden `uygulamam-debug-N` dosyasına dokunun.
4. İnen ZIP dosyasını açın (Dosyalar uygulaması açabilir), içindeki `app-debug.apk` dosyasına dokunup kurun.
5. İlk kurulumda Android "bilinmeyen kaynaklardan yükleme" izni ister; bunu bir kez açın.

## Derlemeyi elle başlatma

Actions → **Debug APK Derle** → **Run workflow**.

## Notlar

- Debug imzası kullanılır, özel keystore yoktur.
- Debug imza anahtarı Actions önbelleğinde tutulur, böylece yeni APK eski sürümün üzerine kurulur.
  Önbellek 7 gün kullanılmazsa GitHub siler; o durumda yeni anahtar oluşur ve telefondaki
  uygulamayı bir kez silip yeniden kurmak gerekir.
- Artifact'ler 30 gün saklanır.
