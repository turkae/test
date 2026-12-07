# Aşama 7 — Test raporu (Oyun Merkezi)

Sayılar çalıştırılan testlerin çıktısındandır. **Hiçbiri canlı Firebase'e karşı değildir.** "Emülatör" = Firebase Auth + Firestore Emulator + GERÇEK `firestore.rules`.

| Katman | Nerede çalıştı | Sonuç |
|---|---|---|
| Firestore kuralları (271 eski + **11 yeni** `gamehub.rules.test.ts`) | yerel | 282/282 geçti |
| Web birim (+ katalog 6, oyun ekranları 8) | yerel | 90/90 geçti |
| Web entegrasyon (hesap 29 + mesajlaşma 21 + ziyaret 15 + Premium 18 + **oyun 16**, emülatör, gerçek kurallar) | yerel | 99/99 geçti |
| Web uçtan uca (Chromium + gerçek arayüz + emülatör) | **yalnızca yerel** | 28/28 geçti (2 yeni adım) |
| `tsc --noEmit`, `vite build` | yerel | temiz / başarılı |
| Android birim (`games/GameTests.kt`: katalog birleştirme, kilit, istem, ViewModel'ler) | **yalnızca CI** `android` | CI sonucuna bakın |
| Android ↔ Firebase, cihazda elle deneme, Compose ekranları | **ÇALIŞTIRILMADI** | — |
| Android'de konuk cevaplama | **YOK** (tasarım: web'dedir) | — |
| Canlı `shadow-dfb6f` projesinde herhangi bir test | **ÇALIŞTIRILMADI** | — |

## Kapsam
- **Kurallar (11):** vitrin görünürlüğü (giriş yapmış/anonim görür, girişsiz göremez, kısıtsız sorgu reddi, devre dışı gizli); `games` içeriği Premium olmayana kapalı; `game_catalog` yalnızca audit'li admin yazar, `questions` alanı reddedilir, silme yok; yerleşik 5 mod belge olmadan açılır; Premium paket oturumu Premium ister; sahte kimlik/büyük-küçük harf hilesi reddedilir; `prompt`/`choice` doğrulaması; cevap değişmezliği, kapalı oturum; seed JSON kurallara uyar.
- **Entegrasyon (16):** vitrin kilidi/Premium'da açılış, Firestore'un geçersiz kılması, kilitli paket içeriği reddi (production + dev modunda da; development'ta açık), yerleşik oturumlar seed'siz, paket oturumu kapısı, istem filtresi, sahip kapat/sil, konuk akışı, tekrar cevap, kapalı/donmuş sahip → kullanılamaz, konuk başkasının cevabını okuyamaz, sahip kendi oturumunu yanıtlayamaz, `validateAnswer` matrisi.
- **Arayüz birimi:** kilit rozeti + Premium ekranına yönlendirme, paket akışı, konuk UID'sinin DOM'da olmaması, silme onayı, kart verisi.
- **E2E:** (1) ücretsiz: vitrin kilitleri, Premium'a yönlendirme, Red/Green oyunu, konuk cevabı, ikinci cevap reddi, sahip görür, **1080×1920 PNG** indirir; (2) Premium paket: yönetici içe aktarımı + dev modu → paket sorusu seçilir, oturum açılır; dev modu kapanınca vitrin yeniden kilitlenir.
- **Mutasyon (elle, geri alındı):** `game_catalog` okuma kapısı kaldırıldı → 1 test başarısız; `g.data.enabled` koşulu kaldırıldı → eski test başarısız.

## Çalıştırılmadı / sınırlar
Android derleme ve testleri yerelde çalıştırılamadı (`dl.google.com` engelli); doğrulayıcı CI'dır. Cihaz/emülatörde Android UI, canlı Firebase, App Check, çoklu cihaz, performans/kota testleri yapılmadı. Ayrıntılı sınırlar: `SECURITY.md` bölüm I.
