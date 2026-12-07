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
8. **Kuralları yayınlayın** (Aşama 2'de gerçek kurallar gelecek; şimdiki kural her şeyi reddeder):
   `cd shadow/firebase && firebase deploy --only firestore:rules`.
9. **Admin yetkisi (Aşama 8'den önce):** Firebase Console → Firestore'da `admin_allowlist/{sizin UID'niz}` belgesini elle
   oluşturacaksınız. UID'yi Authentication → Users listesinden alırsınız. Bu koleksiyona istemci yazamaz.
10. **App Check:** reCAPTCHA v3 site anahtarını oluşturup `VITE_APPCHECK_SITE_KEY` değerine yazın; Android için Play
    Integrity'yi etkinleştirin. Firestore için *zorunlu kılma* adımını uygulama test edildikten sonra açın.
11. **Gizli anahtarlar:** servis hesabı (`*-adminsdk-*.json`) dosyalarını **asla** depoya koymayın. Bu projede gerekmez.
