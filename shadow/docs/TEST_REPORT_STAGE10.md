# Aşama 10 test raporu

## Çalıştırılan (bu oturumda, yerelde — sonuçlar gerçek)
| Paket | Sonuç |
|---|---|
| Firestore kuralları (emülatör) | 287/287 geçti (kurallar bu aşamada değişmedi) |
| Web birim (vitest) + `tsc` | 95/95 geçti, tip hatası yok |
| Entegrasyon (Auth+Firestore emülatörü, gerçek kurallar) | 119/119 geçti |
| E2E (Playwright/Chromium, yerel emülatörler) | **35/35** geçti; yeni adım: firebase.json'daki GERÇEK CSP altında (kullanıcı + admin siteleri) tarayıcı konsolunda CSP ihlali yok |
| `node scripts/preflight.mjs --ci` | temiz (yerel mod bu ortamda `.env.local`/`.firebaserc` olmadığı için beklendiği gibi HATA verir) |
| Android birim | Yerelde derlenemez (`dl.google.com` engelli); CI `SHADOW CI > android` doğrular. Yeni test: boş taban adres |

## Aşama 10 değişiklikleri
TTL `fieldOverrides` (3 koleksiyon), CSP (2 hedef), Android boş `PUBLIC_BASE_URL` koruması, `scripts/preflight.mjs` (CI'a eklendi), sorgu↔indeks denetimi (SECURITY L4), canlı yayın rehberi (SETUP).

## ÇALIŞTIRILMAYAN / yalnızca canlıda ya da cihazda yapılabilen
- Canlı `shadow-dfb6f` projesine karşı HİÇBİR test (erişim yok): kural/indeks dağıtımı, indeks "Enabled" durumu, TTL'nin fiilen silmesi, Hosting başlıkları, canlı Auth, kota.
- App Check (reCAPTCHA v3 doğrulaması, zorunlu kılma); Android'de App Check yoktur.
- Android arayüz/cihaz/emülatör testi, TalkBack/erişilebilirlik, gerçek paylaşım menüsü, Play imzalama.
- Gerçek tarayıcı matrisi (yalnızca Chromium), mobil Safari/Firefox.
- Yük/performans/kota ölçümü, eşzamanlı çok yönetici senaryosu.
- Canlıda CSP: reCAPTCHA/App Check etkinleştirilince tarayıcı konsolunda ihlal çıkarsa `firebase.json` CSP'sine ilgili ana makine eklenmelidir (yerelde reCAPTCHA yüklenmediği için doğrulanamadı).
