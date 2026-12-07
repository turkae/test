# Aşama 9 — Test raporu (Android tamamlama)

Sayılar çalıştırılan testlerin çıktısındandır. **Hiçbiri canlı Firebase'e veya gerçek cihaza karşı değildir.** Firestore kuralları bu aşamada **değişmedi**.

| Katman | Nerede çalıştı | Sonuç |
|---|---|---|
| Firestore kuralları | yerel | 287/287 geçti |
| Web birim | yerel | 95/95 geçti |
| Web entegrasyon (önceki 117 + **2 yeni**: admin bildirim gönderme) | yerel (emülatör, gerçek kurallar) | 119/119 geçti |
| Web uçtan uca (admin kullanıcı detayında bildirim gönderme adımı eklendi) | **yalnızca yerel** | 34/34 geçti |
| Android birim (+ `SharedLinksTest` 5, `NotificationsTest` 6, `PackagePrivacyTest` 6) | **yalnızca CI** `android` | CI **başarılı** |
| CI: `secret-scan`, `web`, `firestore-rules`, `integration`, `android` | GitHub Actions (`79767be`) | hepsi başarılı |
| Android ↔ canlı/emülatör Firebase, gerçek cihaz, Compose arayüz testleri | **ÇALIŞTIRILMADI** | — |
| TalkBack/erişilebilirlik, farklı ekran boyutları, performans | **ÇALIŞTIRILMADI** | — |
| Canlı `shadow-dfb6f` projesinde herhangi bir test | **ÇALIŞTIRILMADI** | — |

## Android kapsamı (yeni)
- **Güvenli web geçişi (misafir akışı):** `SharedLinks` yalnızca kendi sitemizin bağlantı/kullanıcı adını çözer; yabancı ana makine, alt alan adı hilesi, kullanıcı bilgisi, farklı port, `javascript:`/`intent:` şemaları, rezerve/kısa/büyük harfli kimlikler reddedilir; açılan adres temelden kurulur (sorgu/parça atılır). Ekran: yapıştır, aç, hata/tarayıcı yok durumları.
- **Paylaşım/önizleme:** profil bağlantısını paylaş ve web'de gör; oyun bağlantısı paylaş ve misafir görünümünü tarayıcıda aç.
- **Bildirimler:** liste, okunmamış rozeti, okundu/tümünü okundu, sil; tercih kapalıysa dinleme başlamaz; hata/yükleniyor/boş durumları.
- **Ayarlar:** "Kim baktı?" görünürlük tercihi (web ile aynı alan).
- **Durumlar:** Oyun Merkezi yükleniyor + hata + yeniden dene, paket yükleniyor, silinmiş oyun "bulunamadı"; Ziyaretçi ekranında yeniden dene.
- **Gizlilik sözleşme testleri (kaynak/manifest taraması):** admin koleksiyonu/kodu yok, `admin_settings` yalnızca `public`, yalnızca `INTERNET` izni, anonim oturum açılmaz, IP/parmak izi/konum API'si yok.
- **Admin paneli (web):** kullanıcı detayına "Bildirim gönder" (audit'li, `notification_send`); entegrasyon testi: alıcı okur/okundu işaretler/siler, başkası okuyamaz, normal kullanıcı gönderemez, geçersiz/olmayan hedef reddedilir.

## Çalıştırılmadı / sınırlar
Android yerelde derlenemedi (`dl.google.com` engelli); tek doğrulayıcı CI birim testleridir. Compose ekranları, gerçek tarayıcı geçişi (`ACTION_VIEW`), panodan yapıştırma ve paylaşım menüsü cihazda denenmedi. Anlık/arka plan bildirimi, App Links, uygulama içi anonim gönderim bilinçli olarak yoktur. Ayrıntı: `SECURITY.md` bölüm K.
