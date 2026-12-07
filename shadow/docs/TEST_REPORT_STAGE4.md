# Aşama 4 — Test raporu (anonim mesajlaşma ve gelen kutusu)

Sayılar çalıştırılan testlerin çıktısındandır. **Hiçbiri canlı Firebase'e karşı değildir.** "Emülatör" = Firebase Auth + Firestore Emulator + GERÇEK `firestore.rules` (kurallar bu aşamada DEĞİŞMEDİ).

| Katman | Nerede çalıştı | Sonuç |
|---|---|---|
| Firestore kuralları (Aşama 2, değişmedi) | yerel + CI `firestore-rules` | 271/271 geçti |
| Web birim (filtre, sorular, ipuçları, kart yerleşimi, sayfalar) | yerel + CI `web` | 62/62 geçti (8 dosya) |
| Web entegrasyon (hesap 29 + **mesajlaşma 21**, emülatör, gerçek kurallar) | yerel + CI `integration` | 50/50 geçti |
| Web uçtan uca (Chromium + gerçek arayüz + emülatör) | **yalnızca yerel** (Playwright CI'da yok) | 24/24 geçti |
| Android birim (36 `@Test`: doğrulayıcı, use case, ViewModel, gelen kutusu, metin yerleşimi, soru kataloğu) | **yalnızca CI** `android` | CI işi yeşil (derleme + `testDebugUnitTest` + `lintDebug`) |
| Android ↔ Firebase (gerçek/emülatör), cihazda elle deneme | **ÇALIŞTIRILMADI** | — |
| Android hikâye kartı Bitmap çizimi | **ÇALIŞTIRILMADI** (JVM'de test edilemez; yalnızca derlendi) | — |
| Web ↔ Android gerçek hesapla çapraz kullanım | **ÇALIŞTIRILMADI** (canlı proje gerekir) | — |

Son CI koşusu (commit `ac49469`): secret-scan, web, firestore-rules, integration, android — hepsi başarılı.
Bir önceki Android koşusu bir test adındaki geçersiz `;` karakteri yüzünden derlenemedi; düzeltildi (ilk denemede yeşil değildi).

## Mesajlaşma entegrasyon testleri (21) neyi kanıtlar
- Kayıtsız ziyaretçi (ayrı anonim oturum) mesaj gönderir; alıcının gerçek zamanlı aboneliği alır; görünümde gönderen kimliği YOK.
- Aynı batch'te `message_hints` (yalnızca 5 kaba kategori + sistem alanları) ve `sender_limits` yazılır.
- Gönderen mesajı sonradan okuyamaz/değiştiremez/silemez; başka gönderen ve başka kayıtlı kullanıcı da okuyamaz/değiştiremez/silemez/engelleyemez/raporlayamaz.
- Kayıtlı hesap mesaj GÖNDEREMEZ.
- 500 Türkçe karakter ve 250 emoji (500 UTF-16 birimi) kabul; 501 reddedilir.
- İçerik denetimi: boş, küfür (leet/uzatma dahil), bağlantı, telefon/e-posta, tekrar reddedilir ve hiçbir şey yazılmaz; masum cümleler engellenmez.
- Hız sınırı: istemci ön denetimi; **istemci saati oynatılsa bile kural (sunucu zamanı) reddeder**; günde 30; gün atlatma hilesi reddedilir; sayaç silinemez.
- Kapalı alıcı: `acceptingMessages=false`, dondurulmuş, askıya alınmış, yasaklı → gönderilemez (donmuş/askıda: "closed"); geri açılınca gönderilir.
- Alıcı: okundu (yalnızca bir kez), favori, arşiv, yanıt (1–500), silme (mesaj + ipucu), gövde/gönderen alanı/modStatus değiştirilemez.
- Engelleme: engellenen oturum yazamaz (nedeni öğrenmez), başka oturum yazabilir, engel kalkınca yazabilir; uydurma oturum engellenemez.
- Rapor: delil kopyası (gövde + gönderen oturumu) yazılır, mesaj başına tek rapor, gönderen göremez, kullanıcı durumunu değiştiremez.
- Dondurulmuş alıcı yanıt/favori yazamaz ama silebilir; Premium olmayan alıcı ipuçlarını okuyamaz.

Mutasyon denemesi: (1) görünüme gönderen kimliği eklenince "gönderen kimliği YOK" testi başarısız oldu; (2) engelleme yanlış oturuma yazılınca engelleme testi başarısız oldu. Dosya geri alındı.

## E2E (24) — Aşama 4 adımları
Mobil kullanıcı-aracılı ziyaretçi zar + emoji + sayaçla gönderir; dönüşüm ekranı; alıcı sayfa yenilemeden görür, okundu olur;
yanıt; kart gerçekten **1080×1920 PNG** (imza ve boyut baytlardan doğrulandı, >20 KB); ikinci ziyaretçi anında 2. mesaj;
hız sınırı uyarısı; favori/arşiv/sekmeler; rapor + engelleme ve engellenenin (21 sn sonra) genel "gönderilemedi" alması;
onaylı silme; bağlantı kapatılınca form kapanır/açılınca döner; dondurulunca form yok.

## Bilinen boşluklar
- Android arayüzü (Compose) ve `FirebaseMessageRepository` otomatik test edilmedi; sahte depo + derleme.
- E2E CI'da koşmuyor; yerelde koştu.
- Paylaşım (Web Share API / Android chooser) gerçek cihazda denenmedi; web testinde indirme yolu doğrulandı.
- Küfür filtresi bilinçli kısadır; atlatma yolları SECURITY F2'de.
