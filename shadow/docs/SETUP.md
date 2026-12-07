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
   **Admin girişi için Google sağlayıcısını etkinleştirin ve Google hesabınızda 2 adımlı doğrulamayı açın** (Firebase MFA Spark'ta yok).
10. **Platform ayar belgesi (zorunlu):** Console → Firestore → `admin_settings/public` belgesini oluşturun:
    `environment` (string): geliştirme projesinde `development`, **üretim projesinde `production`**;
    `premiumDevMode` (boolean): `false`; `maintenance` (boolean): `false`; `updatedAt` (timestamp): şimdi; `auditId` (string): `seed`.
    Bu belge yoksa dev Premium devre dışı kalır (güvenli varsayılan). `environment` değerini sonradan istemci değiştiremez.
    Geliştirme ve üretim için **ayrı Firebase projeleri** kullanmanız önerilir.
11. **TTL ilkeleri:** Firestore → TTL bölümünde `visits`, `user_activity`, `security_events` koleksiyonları için `expireAt` alanına
    TTL ilkesi ekleyin. Spark'ta çalıştığını ve kotaya etkisini canlıda doğrulayın (bkz. SECURITY.md B-4).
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
- Android'in yerleşik oyun kataloğu web JSON'undan üretilir: `cd web && node scripts/androidCatalog.mjs` (web testi güncelliğini doğrular).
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

