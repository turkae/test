# Mimari (Aşama 1)

## Genel
- **İstemciler:** Android (Compose) ve Web (React). Her ikisi doğrudan Firebase'e konuşur; kendi sunucumuz yoktur.
- **Backend:** Firebase Spark planı (Auth, Firestore, Hosting). Cloud Functions ve Storage kullanılmaz (Blaze gerektirir).
- **Güvenlik sınırı:** yalnızca Firestore Security Rules + App Check. İstemci kodu güvenilmez kabul edilir.

## Android
Katmanlar (paket `com.shadow.app`): `presentation` (Compose + ViewModel) → `domain` (model, repository arayüzü, use case)
← `data` (Firebase uygulamaları). Hilt (`di/`) bağımlılıkları bağlar. Admin paneli Android'de yoktur.
Firebase, `google-services.json` yokken başlatılmaz; `BackendStatus.NOT_CONFIGURED` döner. Bu dosya depoya gönderilmez.

## Web
`src/shared` (tasarım belirteçleri, i18n, Firebase katmanı), `src/app` (kullanıcı uygulaması), `src/admin` (Super Admin).
`vite build --mode app|admin` iki ayrı paket üretir (`dist/app`, `dist/admin`); admin kodu kullanıcı paketine girmez.
Hosting'de iki site: kullanıcı uygulaması ve admin (`X-Robots-Tag: noindex`, `no-store`).
Firebase yapılandırması yoksa `getFirebaseApp()` `FirebaseNotConfiguredError` fırlatır; sahte istemci üretilmez.

## i18n
Kaynak dil Türkçe (`tr.ts`, Android'de `values/`), İngilizce `en.ts` / `values-en/`. Web testi TR ve EN anahtarlarının
birebir aynı olmasını zorlar.

## Aşama 1'de bilinçli olarak YAPILMAYANLAR
Kimlik doğrulama, veri modeli kuralları, mesajlaşma, analitik, Premium, oyunlar, admin işlevleri (bkz. docs/STAGES.md).
