# Kurulum: sizin yapmanız gerekenler

Aşağıdakiler Firebase hesabı gerektirdiği için otomatik yapılamaz. Bunlar tamamlanana kadar uygulamalar
"Firebase yapılandırılmadı" durumunda çalışır (sahte bağlantı yoktur).

1. **Firebase projesi oluşturun** (console.firebase.google.com) — Spark planı, Google Analytics gerekmez.
2. **Authentication:** *Sign-in method* sekmesinde **E-posta/Şifre** ve **Anonim** girişi etkinleştirin.
3. **Firestore Database:** oluşturun (production mode). Konum olarak Avrupa bölgesi (örn. `eur3`) önerilir (KVKK/veri yakınlığı).
4. **Web uygulaması ekleyin** (Proje ayarları → Uygulamalarınız → Web). Çıkan değerleri `shadow/web/.env.local` dosyasına
   `.env.example` şablonuna göre yazın. Bu dosya `.gitignore` ile korunur; **GitHub'a göndermeyin**.
5. **Android uygulaması ekleyin:** paket adı `com.shadow.app`. `google-services.json` dosyasını `shadow/android/app/`
   içine koyun (`.gitignore` ile korunur, GitHub'a gönderilmez). Dosya yokken uygulama derlenir ama "Firebase yapılandırılmadı"
   der. **CI bu dosyayı kullanmaz** (CI yalnızca derleme/test yapar; canlı bağlantı denemez). Kişisel bağlantının taban adresi için
   derlemede `-PshadowPublicBaseUrl=https://<proje>.web.app` verin (boşsa yalnızca `/kullaniciadi` gösterilir).
6. **Hosting:** *Hosting* bölümünde iki site oluşturun (kullanıcı ve admin). `shadow/firebase/.firebaserc.example`
   dosyasını `.firebaserc` olarak kopyalayıp proje ve site kimliklerini yazın.
7. **Firebase CLI:** `npm i -g firebase-tools && firebase login`.
8. **Kuralları ve indeksleri yayınlayın** (Aşama 2 kuralları gerçek ve testlidir):
   `cd shadow/firebase && firebase deploy --only firestore:rules,firestore:indexes`.
   İndeks dağıtımı bu depoda **doğrulanmadı** (canlı proje yok); hata verirse çıktıyı bana iletin.
9. **Admin yetkisi:** Firebase Console → Firestore → `admin_allowlist` koleksiyonunda belge kimliği = **sizin UID'niz** olan bir belge
   oluşturun (alan: `addedAt` timestamp). UID'yi Authentication → Users listesinden alırsınız. İstemci bu koleksiyona yazamaz.
   Admin girişi **e-posta/şifre** iledir (panel Google girişi kullanmaz); güçlü, benzersiz parola ve e-posta hesabınızda 2 adımlı doğrulama kullanın (Firebase MFA Spark'ta yok).
10. **Platform ayar belgesi (zorunlu):** Console → Firestore → `admin_settings/public` belgesini oluşturun:
    `environment` (string): geliştirme projesinde `development`, **üretim projesinde `production`**;
    `premiumDevMode` (boolean): `false`; `maintenance` (boolean): `false`; `updatedAt` (timestamp): şimdi; `auditId` (string): `seed`.
    Bu belge yoksa dev Premium devre dışı kalır (güvenli varsayılan). `environment` değerini sonradan istemci değiştiremez.
    Geliştirme ve üretim için **ayrı Firebase projeleri** kullanmanız önerilir.
11. **TTL ilkeleri:** Aşama 10'dan itibaren `firestore.indexes.json` içindeki `fieldOverrides` ile `visits`, `user_activity`, `security_events`
    için `expireAt` TTL ilkesi tanımlıdır; `firebase deploy --only firestore:indexes` ilkeyi de oluşturur (Console'dan elle eklemek gerekmez).
    Spark'ta çalıştığını ve silmenin gecikmeli (genelde 24 saat içinde) olduğunu canlıda doğrulayın (bkz. SECURITY.md B-4).
12. **App Check:** reCAPTCHA v3 site anahtarını oluşturup `VITE_APPCHECK_SITE_KEY` değerine yazın; Android için Play
    Integrity'yi etkinleştirin. Firestore için *zorunlu kılma* adımını uygulama test edildikten sonra açın. **Anonim hesapla kötüye kullanımı sınırlamanın tek yolu budur** (SECURITY.md B-2).
13. **Gizli anahtarlar:** servis hesabı (`*-adminsdk-*.json`) dosyalarını **asla** depoya koymayın. Bu projede gerekmez.

## Aşama 3 için kısa kontrol listesi (sırayla)
1. Adım 1–4 (proje, Auth sağlayıcıları, Firestore, web yapılandırması). `shadow/web/.env.local`: `.env.example`'daki `VITE_FIREBASE_*` değerleri
   (+ isteğe bağlı `VITE_PUBLIC_BASE_URL`). `VITE_USE_EMULATORS` canlıda **boş** kalmalıdır.
2. Adım 8: kuralları yayınlayın: `cd shadow/firebase && firebase deploy --only firestore:rules,firestore:indexes`.
   **Kurallar yayınlanmadan kayıt çalışmaz** (Firestore varsayılan olarak her şeyi reddeder).
3. Authentication → Settings → **Authorized domains**: web sitenizin alan adı (örn. `<proje>.web.app`) ekli olmalıdır (şifre sıfırlama bağlantıları için).
4. Authentication → Templates: e-posta doğrulama ve şifre sıfırlama şablonlarının dilini/adını isteğe göre düzenleyin.
5. Yerelde çalıştırma: `cd shadow/web && npm ci && npm run dev` (canlı Firebase) — ya da emülatörle: `cd shadow/firebase && firebase emulators:start --only auth,firestore`
   ve `VITE_USE_EMULATORS=true` ile web'i başlatın.
6. Doğrulama: web'de kayıt → profil → kullanıcı adı değiştir; aynı e-posta/şifreyle Android'de giriş → aynı profil görünmeli.
   (Bu iki platformlu canlı akış bu depoda **denenmedi**: canlı Firebase projesi yok; yalnızca emülatör ve birim testleri çalıştırıldı.)

### "Kim baktı?" ekranını denemek (Aşama 5)
Ekran Premium kapısının arkasındadır ve **kullanıcı kendini yükseltemez**. Denemek için yalnızca yönetici (Console) şunlardan birini yapar:
(a) geliştirme projesinde `admin_settings/public` → `environment = development`, `premiumDevMode = true`; veya
(b) `premium_entitlements/{uid}` belgesi oluşturur (`active=true, source=dev, plan=premium, grantedAt, expiresAt=null, updatedAt, auditId`).
Üretim projesinde (a) etkisizdir. Ziyaret kayıtları için `visits.expireAt` TTL ilkesini açın (adım 11).

### Premium'u denemek (Aşama 6)
Premium'u **yalnızca yönetici** açar (kullanıcı kendini yükseltemez; ödeme yok):
- Hesap bazlı: Console'da `premium_entitlements/{uid}` oluşturun (`active=true, source=dev|admin, plan=premium, grantedAt, expiresAt=null, updatedAt, auditId`).
- Platform geneli (yalnızca **geliştirme** projesi): `admin_settings/public` → `environment=development`, `premiumDevMode=true`.
  **Üretim projesinde `environment=production` olmalıdır;** orada `premiumDevMode` hiçbir yetki vermez.
Premium durumu uygulamada "Premium Özellikler" ekranında görünür (kaynak: yönetici / geliştirme modu).

### Oyun Merkezi (Aşama 7)
- Yerleşik 5 ücretsiz mod ek veri gerektirmez. Kuralları ve indeksleri dağıtın (`firebase deploy --only firestore`).
- Premium paketler için `firebase/seed/games.premium.json` içindeki `games` ve `game_catalog` belgelerini Console'dan (veya Aşama 8 paneliyle) içe aktarın; kullanıcılar yazamaz.
- Vitrin kilidi/ücretsiz akış Premium olmayan hesapla, paket akışı Premium (entitlement veya yalnızca geliştirme projesinde dev modu) ile denenir.
- Android (Aşama 12) canlı siteyi tam ekran WebView ile açar; oyun kataloğu üretimi yoktur. Derleme: `cd android && .\gradlew.bat assembleDebug`.
- Oyun bağlantısı `PUBLIC_BASE_URL/g/{oturumId}` biçimindedir; konuk cevabı yalnızca web'dedir.

### Super Admin paneli (Aşama 8) — sizin yapacaklarınız
1. **Kuralları ve indeksleri dağıtın:** `cd firebase && firebase deploy --only firestore` (Aşama 8 kuralı: audit eylem listesine `message_view`, `user_view`).
2. **Yönetici hesabı:** Auth'ta e-posta/şifreli bir hesap oluşturun (uygulamadan kayıt olabilir veya Console → Authentication). UID'sini kopyalayın.
3. **Allowlist:** Console → Firestore → `admin_allowlist` koleksiyonunda **belge kimliği = o UID** olan bir belge oluşturun (ör. alan `addedAt` zaman damgası). Başka yol yoktur; panel/istemci bu koleksiyona yazamaz.
4. **`admin_settings/public`** belgesinin var olduğundan emin olun (`environment`, `premiumDevMode`, `maintenance`, `updatedAt`, `auditId`). Üretimde `environment = production`.
5. **Admin sitesini dağıtın:** `npm --prefix web run build:admin` → Hosting hedefi `admin` (`firebase deploy --only hosting:admin`). Yönetici girişi `https://<admin-site>/`.
6. **Premium paketler:** panelde Oyun Yönetimi → "Tohum JSON içe aktar" ile `firebase/seed/games.premium.json` (Console'dan elle de olur).
7. Kritik işlemlerde panel şifrenizi yeniden sorar (kurallar son 5 dk içinde kimlik doğrulama ister).
Yerelde deneme: `cd firebase && npm run test:e2e` (emülatörde ayrı admin sitesini 4174 portunda çalıştırır).


---

# CANLI YAYIN REHBERİ — `shadow-dfb6f` (Aşama 10)

Bu bölüm baştan sona, sırayla izlenecek tek kontrol listesidir. **Bu depodaki oturumun `shadow-dfb6f` projesine erişimi yoktur; aşağıdaki adımların
hiçbiri bizim tarafımızdan çalıştırılmadı.** Her adımın sonunda "Beklenen sonuç" vardır; beklenenle uyuşmazsa durup çıktıyı bize iletin.

## 0. Önkoşullar
Node 22, Java 17+ (yalnızca yerel emülatör testi için), Firebase CLI: `npm i -g firebase-tools && firebase login`.
Depo: `git clone <repo> && cd test/shadow` (bu klasör `shadow/`'dur; depodaki NEXUS projesine dokunulmaz).

## 1. Firebase Console (elle)
1. Proje `shadow-dfb6f` → **Spark planı** (ödeme bilgisi girmeyin). Blaze'e geçmeyin: mimari Cloud Functions/Storage gerektirmez.
2. **Authentication → Sign-in method:** *E-posta/Şifre* ve *Anonim* → Etkinleştir. (Admin hesabı da e-posta/şifrelidir; Google gerekmez.)
3. **Authentication → Settings → Authorized domains:** `shadow-dfb6f.web.app` ve admin sitenizin alan adı ekli olsun.
4. **Firestore Database:** oluşturun, *production mode*, bölge `eur3`.
5. **Web uygulaması ekleyin** → yapılandırma değerlerini kopyalayın. **Android uygulaması ekleyin** (paket `com.shadow.app`) → `google-services.json` indirin.
6. (Sonra, bkz. adım 7) **App Check** kaydı.

## 2. Yerel yapılandırma dosyaları (GitHub'a GİTMEZ)
```bash
cd shadow
cp web/.env.example web/.env.local          # sonra düzenleyin
cp firebase/.firebaserc.example firebase/.firebaserc
cp ~/Downloads/google-services.json android/app/google-services.json
```
`web/.env.local` (hepsi dolu olmalı; `VITE_USE_EMULATORS` BOŞ ya da `false` kalmalı):
```
VITE_FIREBASE_API_KEY=...            VITE_FIREBASE_AUTH_DOMAIN=shadow-dfb6f.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=shadow-dfb6f VITE_FIREBASE_STORAGE_BUCKET=shadow-dfb6f.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=... VITE_FIREBASE_APP_ID=...
VITE_APPCHECK_SITE_KEY=               # adım 7'den sonra doldurulur
VITE_PUBLIC_BASE_URL=https://shadow-dfb6f.web.app
```
`firebase/.firebaserc`: `default` = `shadow-dfb6f`; hosting hedefleri `app` ve `admin` (aşağıda). Web API anahtarı gizli değildir ama depoya yine de konmaz.
Kontrol: `node scripts/preflight.mjs` → "Preflight temiz" (yerel mod `.env.local`, `.firebaserc`, `google-services.json` varlığını ve `VITE_USE_EMULATORS` değerini denetler).

## 3. Kurallar + indeksler + TTL (ilk dağıtım — hosting'ten ÖNCE)
```bash
cd shadow/firebase
firebase use shadow-dfb6f
firebase deploy --only firestore:rules,firestore:indexes
```
Beklenen: kurallar derlenir; indeksler "building" olur (birkaç dakika sürebilir; Console → Firestore → Indexes'te hepsi *Enabled* olmalı);
TTL: Console → Firestore → TTL'de `visits`, `user_activity`, `security_events` için `expireAt` politikası görünmeli.
İndeks hazır olmadan sorgular `failed-precondition` verir — bekleyin.

## 4. Başlangıç belgeleri (Console → Firestore → belge ekle)
1. `admin_settings/public` (belge kimliği `public`): `environment` string = **`production`**, `premiumDevMode` boolean = `false`, `maintenance` boolean = `false`,
   `updatedAt` timestamp = şimdi, `auditId` string = `seed`. (`environment=production` iken dev Premium hiçbir yetki vermez.)
2. Yönetici hesabı: Authentication → Users → *Add user* (e-posta/şifre; **güçlü ve benzersiz parola**). **UID**'yi kopyalayın.
3. `admin_allowlist/{UID}` (belge kimliği = o UID): alan `addedAt` timestamp. Başka yol yoktur; istemci bu koleksiyona yazamaz.
4. Premium paket verisi (`firebase/seed/games.premium.json`): ya Console'dan `games` ve `game_catalog` belgeleri olarak, ya da admin panelinde
   *Oyun Yönetimi → Tohum JSON içe aktar* ile (adım 6'dan sonra). Kullanıcılar bu koleksiyonlara yazamaz.

## 5. Web derleme + Hosting siteleri
```bash
cd shadow/firebase
firebase hosting:sites:create shadow-dfb6f-admin      # kimlik alınmışsa farklı bir ad seçin; ilk site shadow-dfb6f zaten vardır
firebase target:apply hosting app shadow-dfb6f
firebase target:apply hosting admin shadow-dfb6f-admin   # (.firebaserc dosyanıza yazılır)
cd ../web && npm ci && npm run typecheck && npm test && npm run build && npm run build:admin
cd ../firebase && firebase deploy --only hosting:app
firebase deploy --only hosting:admin
```
Beklenen: `https://shadow-dfb6f.web.app` açılır (giriş/kayıt); `https://shadow-dfb6f-admin.web.app` yalnızca yönetici giriş formunu gösterir.
Yanıt başlıklarında `Content-Security-Policy`, `X-Frame-Options: DENY` olmalı (`curl -sI https://shadow-dfb6f.web.app | grep -i -E "content-security|frame"`);
admin sitede ek olarak `Cache-Control: no-store` ve `X-Robots-Tag: noindex`.
Derleme sırasında `VITE_*` değerleri pakete gömülür: `.env.local`'ı değiştirirseniz yeniden derleyip yeniden dağıtın.

## 6. App Check (SIRASIYLA; yanlış sırada açmak uygulamayı kilitler)
1. Console → App Check → Web uygulaması → **reCAPTCHA v3** sağlayıcısı; site anahtarını `VITE_APPCHECK_SITE_KEY`'e yazın; `npm run build` + `firebase deploy --only hosting:app`.
2. Android → **Play Integrity**; ama bu depodaki Android istemcisi App Check SDK'sı **içermez** (bilinçli sınır, SECURITY K) → Android için zorunlu kılma AÇMAYIN
   ya da Android'e App Check eklenene kadar Firestore zorunluluğunu açmayın (Android kullanıcıları reddedilir).
3. Yalnızca web kullanıyorsanız: Console → App Check → Firestore → önce **Metrics**'te doğrulanmış (verified) isteklerin oranını izleyin; %100'e yakınsa *Enforce*.
4. Geliştirme için debug token: tarayıcıda `self.FIREBASE_APPCHECK_DEBUG_TOKEN = true` ile üretilen token'ı Console'da kaydedin (depoya yazmayın).
Not: App Check Spark'ta ücretsizdir; **anonim hesapla kötüye kullanımı sınırlamanın tek gerçek yolu budur** (SECURITY B-2).

## 7. Android
```bash
cd shadow/android
./gradlew assembleDebug -PshadowPublicBaseUrl=https://shadow-dfb6f.web.app
```
`google-services.json` `android/app/` altında olmalı (yoksa uygulama "Firebase yapılandırılmadı" der). `shadowPublicBaseUrl` boşsa profil/oyun bağlantısı
paylaşımı kapalı sayılır (Aşama 10: boş taban adres bağlantı kabul etmez). Sürüm imzası/Play Store yükleme bu depoda **yoktur**; keystore'u depoya koymayın.

## 8. CANLI DOĞRULAMA SENARYOLARI (hepsi sizin tarafınızdan, canlıda)
| # | Senaryo | Beklenen |
|---|---|---|
| 1 | Web'de kayıt (rıza ile) → e-posta doğrulama → profil | Kayıt olur; `users`, `usernames`, `profiles` belgeleri oluşur |
| 2 | Başka tarayıcıda `/{kullaniciadi}` → anonim mesaj gönder | Mesaj alıcının gelen kutusuna düşer; gönderen kimliği hiçbir ekranda yok |
| 3 | Aynı hesapla Android'de giriş | Aynı profil + aynı mesajlar |
| 4 | Aynı gönderen kısa sürede çok mesaj | Hız sınırı mesajı |
| 5 | Premium olmayan hesap "Kim baktı?" | Kilitli; Console'dan `premium_entitlements/{uid}` verince açılır |
| 6 | `admin_settings/public.premiumDevMode=true` yapın (production) | Premium AÇILMAZ (üretimde dev modu etkisiz) |
| 7 | Admin sitesine allowlist'te olmayan hesapla giriş | Panel açılmaz |
| 8 | Allowlist'teki hesapla giriş → kullanıcı askıya al | Kritik işlemde parola yeniden sorulur; `admin_audit_logs`'a kayıt düşer |
| 9 | Askıdaki kullanıcıyla mesaj alma/gönderme | Reddedilir |
| 10 | Admin panelden "Bildirim gönder" | Android uygulama içi bildirimler listesinde görünür |
| 11 | Oyun Merkezi: ücretsiz mod → bağlantı paylaş → misafir web'den cevap | Cevaplar sahibe düşer; Premium paket Premium'suz kilitli |
| 12 | Hesap silme | Kendi belgeleri silinir; başkalarının bıraktığı ziyaret/tepki kayıtları TTL ile düşer |
| 13 | Kota: Console → Usage | Okuma/yazma Spark limitlerinin (50K okuma, 20K yazma/gün) altında |
| 14 | Hosting başlıkları + tarayıcı konsolunda CSP ihlali | Yok (`F12 → Console`'da "Content Security Policy" uyarısı olmamalı) |

## 9. Geri alma (rollback)
- Hosting: Console → Hosting → ilgili site → *Release history* → önceki sürüm → *Rollback* (veya `firebase hosting:clone`).
- Kurallar: eski `firestore.rules` sürümünü git'ten alıp `firebase deploy --only firestore:rules`. **Kuralları gevşetmeyin**; acil durumda `admin_settings/public.maintenance=true`.
- Yönetici erişimini kesmek: Console'dan `admin_allowlist/{uid}` belgesini silin (anında etkili; token claim kullanılmaz).

---

# Aşama 11 sonrası: ek kurulum adımları

1. **Kurallar + indeksler + TTL yeniden dağıtın** (yeni koleksiyonlar `client_sessions`, `client_events`, `message_telemetry`, `ip_bans`; yeni indeks `client_events(sessionId, ts)`; yeni TTL'ler):
   `cd firebase && firebase deploy --only firestore:rules,firestore:indexes` — indeks "Enabled" olana kadar bekleyin (admin "IP & Cihaz İzleme" olay listesi için).
2. **`admin_settings/public`** belgesine isteğe bağlı `registrationsOpen` (boolean, varsayılan açık) alanı eklenir; panelden de değiştirilir.
3. **Web'i yeniden derleyip dağıtın:** `cd web && npm run build && npm run build:admin && cd ../firebase && firebase deploy --only hosting` (CSP artık `https://ipwho.is` içerir).
4. **Kişisel bağlantı biçimi:** `https://shadow-dfb6f.web.app/u/<kullaniciadi>` (eski `/<kullaniciadi>` de çalışır).
5. **Android:** `.\gradlew.bat assembleDebug` — taban adres varsayılan `https://shadow-dfb6f.web.app` (`-PshadowPublicBaseUrl=` ile değiştirilebilir).
6. **Hukuki:** aydınlatma metni (`0.2-taslak`) IP/konum toplamayı belirtir; yayından önce hukukçuya gösterin.
7. **Doğrulama:** (a) başka tarayıcıdan `/u/<kullanici>` açıp mesaj gönderin → admin panel → *IP & Cihaz İzleme* → "Mesaj gönderenler" satırı + Mesajlar → mesaj detayında "Gönderen telemetrisi"; (b) bir IP'yi engelleyip aynı ağdan tekrar gönderin → reddedilmeli (VPN ile atlanabilir); (c) Sistem Ayarları → "Yeni kayıtlar açık"ı kapatıp yeni kayıt deneyin → reddedilmeli.
