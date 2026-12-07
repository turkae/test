# Güvenlik: neyin garantisi var, neyin yok (Aşama 2)

Spark planında sunucu kodumuz yoktur. Güvenlik sınırı **Firestore Security Rules + App Check**'tir. Bu belge, kuralların **gerçekten garanti ettiklerini**
ve **garanti edemediklerini** ayrı ayrı listeler. Kanıt: `firebase/tests/` (271 emulator testi, [TEST_REPORT.md](TEST_REPORT.md)) ve
kural mutasyon testi ([MUTATION_TESTS.md](MUTATION_TESTS.md)).

## A. Kurallarla GARANTİ edilenler (kanıtlı)

| Garanti | Mekanizma |
|---|---|
| Varsayılan reddet | Dosya sonunda `match /{document=**} { allow ...: if false }`; tanımsız yollar reddedilir |
| Admin yetkisi kullanıcı tarafından alınamaz/sahtelenemez | `admin_allowlist/{uid}` belgesinin varlığı; yalnızca Console yazar. Sahte `admin/role/isPremium` claim'leri hiçbir kuralda kullanılmaz (testli) |
| Audit olmadan kritik admin işlemi yapılamaz | Hedef yazma, aynı batch'teki `admin_audit_logs` kaydına `getAfter/existsAfter` ile bağlanır; kayıt önceden yoksa, sahibi o admin ise ve `targetPath` eşleşiyorsa geçer. Eski kayıt yeniden kullanılamaz |
| Kritik işlemler yeniden kimlik doğrulama ister | `auth_time` son 5 dk (kullanıcı durumu, Premium, ayarlar, oturum yasağı) |
| Audit kayıtları değiştirilemez | `update/delete: false` (append-only) |
| Kullanıcı Premium alamaz/uzatamaz | `premium_entitlements` yalnızca audit'li admin; `billing` kaynağı reddedilir |
| Geliştirme Premium'u üretimde açılamaz | `premiumDevMode` yalnızca `environment=='development'` iken yazılabilir ve **etkilidir**; `environment` istemciden değiştirilemez, Console'dan belirlenir |
| Premium kapıları kural düzeyinde | gönderen ipuçları, ziyaretçi/Kim baktı?, profil istatistikleri, Premium oyun, premium tema (yalnızca Premium + aktif hesap) |
| Mesajı yalnızca alıcı ve admin okur | gönderen, başka kullanıcı, başka anonim oturum, girişsiz → reddedilir |
| Gönderen mesajı değiştiremez/silemez/okuyamaz | yalnızca `create`; alıcı yalnızca favori/arşiv/okundu/cevap alanlarını değiştirir, gövde ve gönderen sabit |
| Kayıtlı hesap anonim mesaj gönderemez | `isAnon()` + hint/limit belgeleri de `isAnon()` ister → `senderSession` hiçbir zaman hesap kimliği değildir |
| Hız sınırı | 20 sn bekleme, günde ≤30; sayaç yalnızca +1; silerek sıfırlama yok; tek artışla tek mesaj |
| Engellenen/yasaklı oturum gönderemez | `blocked_users` ve `sender_bans` kontrolü gönderim anında |
| Askıdaki/yasaklı hesap yazamaz, kendini aklayamaz, silerek kaçamaz | `users.status` kontrolü |
| İpucu ve ziyaret kayıtlarında IP/konum/parmak izi/user-agent yok | alan beyaz listesi + kategori numaralandırmaları; kesin konum yazılamaz |
| "Kim baktı?" kimliği yalnızca açık izinle | `visitorUid` yalnızca kayıtlı + `showAsVisitor=true` + kendi UID'si |
| Profil sahibi ziyaret kaydını kapatabilir | `trackVisits=false` → kayıt yazılamaz |
| Rapor delili sahtelenemez | `bodySnapshot` ve `senderSession` mesajdan doğrulanır |
| Sahte bildirim oluşturulamaz | `notifications` yalnızca audit'li admin |
| KVKK saklama süresi | ziyaret 180, aktivite 365, güvenlik olayı 180 gün `expireAt` zorunlu (bkz. C-4) |
| KVKK rızası | kayıt belgesinde `consent{privacyVersion, at}` zorunlu |

## B. Kurallarla GARANTİ EDİLEMEYENLER — sunucu gerektirir (güvenliymiş gibi sunulmaz)

| # | Konu | Gerçek durum | Azaltım / çözüm yolu |
|---|---|---|---|
| 1 | **Gönderen oturum UID'si alıcıya görünür** | `messages.senderSession` anonim Firebase UID'sidir; gerçek kimlik değildir ama alıcı belgeyi okuyunca görür. Engelleme ve hız sınırı için gereklidir. İki alıcı iş birliği yaparsa aynı oturumun iki profile yazdığını eşleştirebilir | UI bu değeri **göstermemeli** (Aşama 4). Tam çözüm: gönderen kimliğini alıcıdan gizleyen sunucu/HMAC (Blaze) |
| 2 | **Yeni anonim hesapla limit/yasak aşılır** | Anonymous Auth'ta sınırsız hesap açılabilir; rate limit ve `sender_bans` oturum bazlıdır | **App Check zorunlu kılınmalı** (SETUP). IP bazlı limit Spark'ta imkânsız. Tam çözüm: Cloud Functions + IP/cihaz sinyali (Blaze) |
| 3 | **İstemci analitiği doğrulanmamış** | `visits`, `analytics_daily`, `user_activity`, `security_events`, `message_hints` istemci beyanıdır; değiştirilmiş istemci yanlış kategori/sayı yazabilir. Kurallar yalnızca biçim, zaman, kimlik tutarlılığı ve günlük tekilleştirmeyi zorlar | Her kayıtta `trust` etiketi; arayüz "istemci beyanı" demeli. `server_verified` hiçbir kayda verilemez |
| 4 | **TTL (otomatik silme)** | `expireAt` zorunlu, ancak silmeyi Firestore TTL **ilkesi** yapar; ilke Console/CLI'dan etkinleştirilmelidir ve Spark'taki kota/ücret davranışı canlı projede **doğrulanmalıdır** | SETUP adım 8; doğrulanana kadar süre dolan kayıtların silindiği iddia edilmez |
| 5 | **Küfür/hakaret filtresi** | Yalnızca istemci tarafında olacak (Aşama 4); atlatılabilir. Kurallar yalnızca uzunluk/biçim doğrular | Raporlama, engelleme, admin moderasyonu. Tam çözüm: sunucu tarafı filtre (Blaze) |
| 6 | **Admin OKUMALARI kaydedilemez** | Kurallar okumayı audit'leyemez; admin mesaj okuması audit'siz mümkündür (yalnızca yazma işlemleri zorunlu audit'li) | Admin arayüzü okuma olaylarını `admin_audit_logs`'a istemci tarafından yazar (**en iyi çaba**, atlanabilir). Gizlilik politikası yönetici erişimini açıkça belirtmelidir |
| 7 | **Başka kullanıcının Auth hesabı silinemez/devre dışı bırakılamaz** | Admin SDK gerekir | `users.status` ile Firestore erişimi kesilir; hesap Auth'ta aktif kalır (giriş yapar ama hiçbir şey yazamaz). Auth kaydı Console'dan/yerel betikle silinir |
| 8 | **Admin fiziksel silme yapamaz** | `delete: false` (audit zorunluluğu delete'e bağlanamaz, çünkü silme isteği `auditId` taşıyamaz) | Silme = `status:'deleted'` / `enabled:false` / `modStatus:'removed'` (audit'li). Tam temizlik Console/Admin SDK |
| 9 | **Kullanıcı hesabı silince tüm verisi silinmez** | İstemci kendi belgelerini silebilir (users, profil, usernames, mesajları, aktivite); başkalarının oluşturduğu kayıtlar (ör. anonim ziyaret kayıtları) kalır | Ziyaret/aktivite TTL ile süresi dolunca silinir (C-4). Kullanıcı arayüzü silme sırasını batch ile yapmalı (Aşama 3) |
| 10 | **Gerçek ödeme/abonelik** | Doğrulama sunucu ister | `billing` kaynağı kurallarca reddedilir; ödeme geldiğinde sunucu tarafı gerekir |
| 11 | **Arka plan push** | Gönderici sunucu ister | Aşama 1 kararı: yalnızca uygulama içi bildirim |
| 12 | **Admin 2 adımlı doğrulama (MFA)** | Firebase Auth MFA, Identity Platform (Blaze) ister | **Admin girişini Google sağlayıcısıyla yapın ve Google hesabında 2 adımlı doğrulama açın.** Admin hesabı ele geçirilirse tüm admin yetkisi ele geçer |
| 13 | **Kullanıcı adı tahmini** | `usernames` tekil `get`'e açıktır (profil bağlantısı çözümü için); sıralı deneme mümkün | Liste yasak. App Check + Aşama 3'te istemci gecikmesi. Tam çözüm sunucu hız sınırı |
| 14 | **Kural maliyeti** | `get/exists` çağrıları **okuma kotasından** sayılır. Mesaj gönderme birkaç kural okuması (tahmini ≈5–7; ölçülmedi) ekler; günlük 50K okuma sınırında pratik tavan düşer | Aşama 10'da kota ölçümü; yoğun yollarda kural okumaları azaltılabilir |
| 15 | **Yarış durumları** | Durum (`active`) kontrolü yazma anındadır; askıya alma ile eşzamanlı bir işlem çok kısa süre geçebilir | Kabul edilen sınır |

## C. Yönetim ve dağıtım notları
1. İlk admin UID'si **yalnızca Console'dan** `admin_allowlist` koleksiyonuna eklenir; `admin_settings/public` da Console'dan oluşturulur (bkz. SETUP).
2. **Geliştirme ve üretim için AYRI Firebase projeleri kullanın.** Dev projede `environment:'development'`, üretimde `'production'`. Üretimde dev bayrağı kurallarca açılamaz ve etkisizdir; ek güvence olarak ayrı proje önerilir.
3. Servis hesabı anahtarı (`*-adminsdk-*.json`) ve gizli bilgiler depoya konmaz (`.gitignore` + CI taraması).
4. Kurallar ve istemci yapılandırması ayrı yönetilir: `firebase/` (kurallar, indeksler) ↔ `web/.env.local`, `android/app/google-services.json` (ignore).

## D. Hukuki
Mesajlar uçtan uca şifreli değildir; yönetici moderasyon amacıyla içeriğe erişebilir. Bu, gizlilik politikasında ve rıza metninde açıkça yazılmalıdır (Aşama 10).
Gönderen kimliği sistemde **tutulmadığı** için yönetici de göremez; yalnızca anonim oturum kimliği ve kategorik ipuçları vardır.
Aydınlatma metni, açık rıza ve saklama süreleri **taslaktır**; yayından önce bir hukukçu incelemelidir.
