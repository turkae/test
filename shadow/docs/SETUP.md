# Kurulum: sizin yapmanız gerekenler

Aşağıdakiler Firebase hesabı gerektirdiği için otomatik yapılamaz. Bunlar tamamlanana kadar uygulamalar
"Firebase yapılandırılmadı" durumunda çalışır (sahte bağlantı yoktur).

1. **Firebase projesi oluşturun** (console.firebase.google.com) — Spark planı, Google Analytics gerekmez.
2. **Authentication:** *Sign-in method* sekmesinde **E-posta/Şifre** ve **Anonim** girişi etkinleştirin.
3. **Firestore Database:** oluşturun (production mode). Konum olarak Avrupa bölgesi (örn. `eur3`) önerilir (KVKK/veri yakınlığı).
4. **Web uygulaması ekleyin** (Proje ayarları → Uygulamalarınız → Web). Çıkan değerleri `shadow/web/.env.local` dosyasına
   `.env.example` şablonuna göre yazın. Bu dosya `.gitignore` ile korunur; **GitHub'a göndermeyin**.
5. **Android uygulaması ekleyin:** paket adı `com.shadow.app`. `google-services.json` dosyasını `shadow/android/app/`
   içine koyun (`.gitignore` ile korunur, GitHub'a gönderilmez). CI için bu dosyanın içeriğini GitHub Secrets'a
   (`GOOGLE_SERVICES_JSON`) ekleyeceğiz (Aşama 3'te iş akışına bağlanır).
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
