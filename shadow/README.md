# SHADOW — YOUR SECRETS. YOUR WORLD.

Anonim mesajlaşma ve sosyal etkileşim platformu. Bu klasör, depodaki **NEXUS** projesinden tamamen bağımsızdır;
NEXUS dosyalarına ve iş akışına dokunulmaz.

| Klasör | İçerik |
|---|---|
| `android/` | Kotlin + Jetpack Compose + Material 3 + Hilt, paket adı `com.shadow.app` |
| `web/` | React + TypeScript + Vite. İki ayrı çıktı: kullanıcı uygulaması ve Super Admin |
| `firebase/` | Firestore kuralları, indeksler, Hosting yapılandırması, kural testleri (Emulator) |
| `docs/` | Mimari, kurulum, güvenlik, aşama planı |

## Durum: AŞAMA 2 (veri modeli ve güvenlik kuralları)

Aşama 2: 21 koleksiyonluk Firestore modeli, `firestore.rules`, indeksler, 271 Emulator testi, mutasyon testi
([DATA_MODEL](docs/DATA_MODEL.md), [SECURITY](docs/SECURITY.md), [TEST_REPORT](docs/TEST_REPORT.md), [MUTATION_TESTS](docs/MUTATION_TESTS.md)).

Aşama 1: derlenen Android/Web iskeletleri, tasarım belirteçleri, TR/EN dil altyapısı, Firebase yapılandırma katmanı
(yapılandırma yoksa açıkça "yapılandırılmadı" der), her şeyi reddeden Firestore kuralı ve emulator testleri.

**Henüz YOK:** kayıt/giriş, mesajlaşma, Premium, oyunlar, admin işlevleri. Admin ekranı bu aşamada yalnızca kilit ekranıdır.
Canlı Firebase bağlantısı yoktur; Firebase hesabı oluşturulunca [docs/SETUP.md](docs/SETUP.md) izlenir.

## Komutlar

```
cd web && npm ci && npm run typecheck && npm test && npm run build
cd firebase && npm ci && npm run test:rules        # Java gerekir (Firestore Emulator)
cd android && ./gradlew assembleDebug testDebugUnitTest
```
