# Aşama 8 — Test raporu (Super Admin paneli)

Sayılar çalıştırılan testlerin çıktısındandır. **Hiçbiri canlı Firebase'e karşı değildir.** "Emülatör" = Firebase Auth + Firestore Emulator + GERÇEK `firestore.rules`.

| Katman | Nerede çalıştı | Sonuç |
|---|---|---|
| Firestore kuralları (282 eski + **5 yeni** `admin8.rules.test.ts`) | yerel | 287/287 geçti |
| Web birim (admin kabuğu/kapı/yeniden doğrulama/kaynak taraması dahil) | yerel | 95/95 geçti |
| Web entegrasyon (önceki 99 + **18 yeni** `adminService.integration.test.ts`, emülatör, gerçek kurallar) | yerel | 117/117 geçti |
| Web uçtan uca (Chromium + gerçek arayüz + emülatör; kullanıcı sitesi 4173 + admin sitesi 4174) | **yalnızca yerel** | 34/34 geçti (6 yeni adım) |
| `tsc --noEmit`, `vite build` (app + admin) | yerel | temiz / başarılı |
| Android | **değişmedi** (admin Android'de yok) | CI `android` işi önceki testleri çalıştırır |
| Canlı `shadow-dfb6f` projesinde herhangi bir test | **ÇALIŞTIRILMADI** | — |
| Cihazda/gerçek tarayıcıda elle deneme, ekran okuyucu, erişilebilirlik denetimi | **ÇALIŞTIRILMADI** | — |

## Kapsam
- **Kurallar (5):** `message_view`/`user_view` audit eylemleri (admin yazar; kullanıcı/başka admin adına/bilinmeyen eylem reddedilir; kayıt değiştirilemez); askıya alma yalnızca audit + taze oturumla; admin tüm yönetim koleksiyonlarını listeler, normal kullanıcı hiçbirini listeleyemez. **Mutasyon (elle, geri alındı):** kuraldan `message_view` çıkarıldı → 2 test başarısız oldu.
- **Entegrasyon (18):** allowlist dışı hesap oturum tutamaz; normal kullanıcı hiçbir yönetim okuma/yazmasını yapamaz (9 işlem); yeniden doğrulama; kullanıcı arama (önek/UID); askıya alma → mesaj alamaz, kaldırma → alır, kendine uygulanamaz, audit hedefleri doğru; Premium ver/kaldır/yeniden ver ve hesap durumu ile tutarlılık; mesaj listesi/filtre/arama/ayrıntı (istemci beyanı ipuçları dahil); içerik kaldırma (alıcı `[removed]` görür); oturum engeli/kaldırma (gönderemez/gönderir); şikâyet: inceleme → reddet, kaldır+engelle TEK atomik işlem ve 3 audit, silinmiş mesajda rapor kapatma; tohum içe aktarma (Premium okur, ücretsiz okuyamaz, kapatınca erişim kalkar, gerçek repo tohumu), yerleşik modlar/geçersiz giriş reddi; ayarlar (dev modu development'ta açılır ve Premium verir, production'da istemci engeller); güvenlik olayı incelemesi; istatistik toplulaştırmaları; audit değiştirilemezliği.
- **Arayüz birimi:** yapılandırma yoksa kilit ekranı; oturum yokken yalnızca giriş; allowlist dışı hesapta panel render edilmez ve oturum kapatılır; admin için 12 modül; yeniden kimlik doğrulama penceresi ve tek yeniden deneme; kullanıcı uygulaması kaynağında admin bağlantısı olmaması.
- **E2E (6 yeni):** kullanıcı uygulamasında `href*=admin` yok ve allowlist dışı hesap panele giremez; yönetici girer, 12 modül + sayımlar, 390 px'te 8 modülde yatay taşma yok; mesaj listesi/arama/ayrıntı/rozetler ve içerik kaldırma; şikâyet delili + reddetme, kullanıcı askıya alma/aktifleştirme, Premium verme/kaldırma; tohum içe aktarma, dev modu ayarı, audit listesinde tüm eylemler; çıkış.

## Çalıştırılmadı / sınırlar
Canlı Firebase, gerçek Hosting dağıtımı, App Check, çoklu yönetici/eşzamanlı işlem, kota, performans, erişilebilirlik denetimi, gerçek cihaz görsel kontrolü yapılmadı. Kullanıcı paketinde admin **kodu** yoktur; yalnızca ortak i18n sözlüğündeki iki kilit-ekranı metni (`admin_allowlist` sözcüğü geçen açıklama) paketlenir. Ayrıntılı sınırlar: `SECURITY.md` bölüm J.
