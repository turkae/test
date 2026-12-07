# Aşama 6 — Test raporu (Premium sistem ve geliştirme modu)

Sayılar çalıştırılan testlerin çıktısındandır. **Hiçbiri canlı Firebase'e karşı değildir.** "Emülatör" = Firebase Auth + Firestore Emulator + GERÇEK `firestore.rules` (kurallar bu aşamada DEĞİŞMEDİ).

| Katman | Nerede çalıştı | Sonuç |
|---|---|---|
| Firestore kuralları (Aşama 2, değişmedi) | yerel | 271/271 geçti |
| Web birim (+13: Premium değerlendirme, Premium ekranı, gelen kutusu ipuçları/filtre/kilit) | yerel | 76/76 geçti |
| Web entegrasyon (hesap 29 + mesajlaşma 21 + ziyaret 15 + **Premium 18**, emülatör, gerçek kurallar) | yerel | 83/83 geçti |
| Web uçtan uca (Chromium + gerçek arayüz + emülatör) | **yalnızca yerel** | 26/26 geçti (1 yeni adım) |
| Android birim (+16 `@Test`: politika, filtre, ViewModel ipuçları) | **yalnızca CI** `android` | CI sonucuna bakın |
| Android ↔ Firebase, cihazda elle deneme, Compose ekranları | **ÇALIŞTIRILMADI** | — |
| Canlı `shadow-dfb6f` projesinde herhangi bir test | **ÇALIŞTIRILMADI** | — |

## Entegrasyon (18) kapsamı
- **Tek yetki katmanı tutarlılığı:** 8 senaryoda (yok / aktif / süresi dolmuş / pasif entitlement; dev mod + development; dev mod + production; dev kapalı; production + geçerli entitlement) istemcinin hesapladığı `premium/premiumSource`, kuralın gerçekten verdiği karara (p_ tema yazımı) **eşit**. Donmuş hesap: entitlement + dev mod olsa bile Premium değil.
- **Kendini yükseltememe:** kullanıcı `premium_entitlements` (create/update), `admin_settings/public` (set/update, `environment` değiştirme), `admin_allowlist` yazamaz; `users`/`profiles`'a `premium/isPremium/role/admin` alanı ekleyemez.
- **Temalar:** Premium olmayan `p_` tema yazamaz (PREMIUM_REQUIRED); entitlement ile yazar; Premium bitince mevcut tema kalır, başka `p_` seçilemez, ücretsize dönülebilir.
- **Gönderen ipuçları:** Premium değilken sorgu reddedilir → kilitli; Premium iken görünümde yalnızca `{id, deviceCat, osCat, browserCat, screenCat, source, sentAt, trust}` (alan listesi birebir; ham oturum UID'si yok); başka alıcının ipucu gelmez; gönderen ve başka kullanıcı okuyamaz; ipucu güncellenemez.
- **Oyun/paket kilidi (Aşama 7 altyapısı):** Premium olmayan yalnızca etkin ücretsizleri görür; kısıtsız ve zorla-Premium sorgular reddedilir; Premium hepsini görür; dev mod yalnızca `development`'ta açar; donmuş hesap açamaz.

## Mutasyon denemesi (elle, dosya geri alındı)
İstemcideki dev mod koşulundan `environment === "development"` kaldırıldı → "geliştirme modu + production" tutarlılık testi başarısız oldu.

## Web birim kapsamı
Premium değerlendirme matrisi (süre sınırı, dev mod, donmuş hesap, öncelik); Premium ekranı (kilitli: 6 özellik kilitli, **satın alma düğmesi yok**; entitlement; dev mod uyarısı); gelen kutusu (Premium değilken ipucu sorgusu **atılmaz**, kilit bilgisi; Premium iken rozet, ipuçları, "doğrulanmamış" notu, cihaz filtresi; kural reddederse kilide dönüş).

## E2E (yeni adım)
Dev mod açıkken: Premium ekranı "GELİŞTİRME MODU" der; Aurora teması seçilir ve **başka tarayıcıdaki ziyaretçiye** `p_aurora` olarak görünür; WhatsApp kaynaklı mobil ziyaretçi mesaj gönderir → ipuçlarında "WhatsApp, Mobil" görünür, kaynak filtresi listeyi daraltır; yönetici dev modu kapatınca rozet kalkar, filtre/ipucu/Kim baktı?/tema kilitlenir.

## Bilinen boşluklar
- Android Compose ekranları ve `FirebaseMessageRepository.hints` / `FirebaseAccountRepository` dev modu okuması otomatik test edilmedi (sahte depo + derleme/lint CI'da).
- Android'de oyun/paket erişim servisi yok (yalnızca özellik kataloğu); web'de var ve testli.
- E2E CI'da koşmuyor. Canlı projede `environment` değerini kurulumda doğrulamak sizin işiniz (SECURITY H2).
- Sınırlar: [SECURITY H](SECURITY.md).
