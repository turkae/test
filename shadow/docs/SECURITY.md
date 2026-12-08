# Güvenlik: neyin garantisi var, neyin yok (Aşama 2–4)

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
| 4 | **TTL (otomatik silme)** | `expireAt` zorunlu, ancak silmeyi Firestore TTL **ilkesi** yapar; ilke Aşama 10'dan itibaren `firestore.indexes.json` içinde tanımlıdır (`firebase deploy --only firestore:indexes` ile oluşur); canlıda etkinliği ve Spark'taki kota/ücret davranışı canlı projede **doğrulanmalıdır** | SETUP adım 8; doğrulanana kadar süre dolan kayıtların silindiği iddia edilmez |
| 5 | **Küfür/hakaret filtresi** | Yalnızca istemci tarafında olacak (Aşama 4); atlatılabilir. Kurallar yalnızca uzunluk/biçim doğrular | Raporlama, engelleme, admin moderasyonu. Tam çözüm: sunucu tarafı filtre (Blaze) |
| 6 | **Admin OKUMALARI kaydedilemez** | Kurallar okumayı audit'leyemez; admin mesaj okuması audit'siz mümkündür (yalnızca yazma işlemleri zorunlu audit'li) | Admin arayüzü okuma olaylarını `admin_audit_logs`'a istemci tarafından yazar (**en iyi çaba**, atlanabilir). Gizlilik politikası yönetici erişimini açıkça belirtmelidir |
| 7 | **Başka kullanıcının Auth hesabı silinemez/devre dışı bırakılamaz** | Admin SDK gerekir | `users.status` ile Firestore erişimi kesilir; hesap Auth'ta aktif kalır (giriş yapar ama hiçbir şey yazamaz). Auth kaydı Console'dan/yerel betikle silinir |
| 8 | **Admin fiziksel silme yapamaz** | `delete: false` (audit zorunluluğu delete'e bağlanamaz, çünkü silme isteği `auditId` taşıyamaz) | Silme = `status:'deleted'` / `enabled:false` / `modStatus:'removed'` (audit'li). Tam temizlik Console/Admin SDK |
| 9 | **Kullanıcı hesabı silince tüm verisi silinmez** | İstemci kendi belgelerini silebilir (users, profil, usernames, mesajları, aktivite); başkalarının oluşturduğu kayıtlar (ör. anonim ziyaret kayıtları) kalır | Ziyaret/aktivite TTL ile süresi dolunca silinir (C-4). Kullanıcı arayüzü silme sırasını batch ile yapmalı (Aşama 3) |
| 10 | **Gerçek ödeme/abonelik** | Doğrulama sunucu ister | `billing` kaynağı kurallarca reddedilir; ödeme geldiğinde sunucu tarafı gerekir |
| 11 | **Arka plan push** | Gönderici sunucu ister | Aşama 1 kararı: yalnızca uygulama içi bildirim |
| 12 | **Admin 2 adımlı doğrulama (MFA)** | Firebase Auth MFA, Identity Platform (Blaze) ister | **Admin girişini Google sağlayıcısıyla yapın ve Google hesabında 2 adımlı doğrulama açın.** Admin hesabı ele geçirilirse tüm admin yetkisi ele geçer |
| 13 | **Kullanıcı adı / e-posta tahmini** | `usernames` ve `email_index` tekil `get`'e GİRİŞSİZ açıktır (profil bağlantısı çözümü ve kayıtta canlı "alınmış mı" kontrolü için); sıralı deneme mümkün. `email_index` belge kimliği SHA-256(e-posta)'tır, düz e-posta saklanmaz; yine de bilinen bir e-postanın kayıtlı olup olmadığı öğrenilebilir (Firebase Auth'ın kendi e-posta numaralandırma korumasıyla aynı sınıf risk) | Liste yasak. App Check + Aşama 3'te istemci gecikmesi. Tam çözüm sunucu hız sınırı |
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

## E. Aşama 3 (hesap sistemi): bilinen sınırlar
Aşama 3'te `firestore.rules` **değiştirilmedi**; hesap işlemleri Aşama 2 kurallarının üstünde çalışır. Kanıt: kural testleri 271/271 (aynı), ek olarak
Auth+Firestore emülatörüne karşı hesap servisi entegrasyon testleri (TEST_REPORT_STAGE3).

| # | Konu | Gerçek durum |
|---|---|---|
| E1 | **Hesap silme atomik değildir** | Sıra: şifreyle yeniden doğrulama → bağlı veriler → profil+usernames+users (tek batch) → Auth hesabı. Veri adımı başarısızsa hesap hâlâ girişe açıktır ve işlem tekrarlanır. Veri silinip Auth silme başarısız olursa Auth hesabı kalır (girişte "kaydı tamamla" ekranı çıkar). Çözüm yolu: Admin SDK (Blaze) |
| E2 | **Başkalarının oluşturduğu kayıtlar silinmez** | Başkalarının bu kullanıcının mesajlarına bıraktığı tepkiler ve profiline düşen ziyaret kayıtları kullanıcı tarafından silinemez (kurallar bunu vermez); yalnızca TTL (`expireAt`) ile süresi dolunca veya Premium liste ile silinir. TTL ilkesi indeks dosyasıyla dağıtılır (SETUP 11, canlıda doğrulanmalı) |
| E3 | **Anonim girişte IP sınırı** | Firebase anonim giriş sınırı IP başınadır; ortak ağda ziyaretçiler geçici engellenebilir. İstemci hata gösterir, aşmaz |
| E4 | **E-posta numaralandırma** | Şifre sıfırlama ve giriş ekranı hesap varlığını ifşa etmeyen nötr mesaj verir. Kayıtta "e-posta kullanımda" hatası hesap varlığını gösterir (kayıt akışının doğası); Firebase "e-posta numaralandırma koruması" Console'dan açılabilir (açık kalır, davranış değişebilir) |
| E5 | **E-posta doğrulaması zorunlu tutulmaz** | Doğrulanmamış hesap profil ve ayarları kullanır; doğrulama bandı gösterilir. Aşama 4'te mesaj alma/gönderme için doğrulamanın zorunlu olup olmayacağı onayınıza bırakılmıştır |
| E6 | **Oturum yönetimi** | Oturum belirteçlerini Firebase Auth SDK'sı saklar/yeniler (web ve Android'de kendi kalıcılığı). "Tüm cihazlardan çıkış" ve belirteç iptali Admin SDK ister (Spark'ta yok): çıkış yalnızca o cihazın oturumunu kapatır. Çoklu cihaz girişi testlidir (iki bağımsız oturum aynı hesabı okur) |
| E7 | **Kullanıcı adı yarışı** | İki kişi aynı anda aynı adı alamaz: `usernames/{ad}` belgesinin `create` kuralı ve aynı batch'te `users` ile tutarlılık sunucuda zorlanır (3'lü paralel kayıt testi, tam bir başarı). Kullanıcı adı değişimi 7 günde bir |
| E8 | **Premium sadece gösterim** | İstemci `premium_entitlements`'i yalnızca okur; yazma kural tarafından reddedilir (Aşama 2 testleri). Premium tema seçimi kurallarca da reddedilir (testli). Dev modu Aşama 6 |
| E9 | **Admin yetkisi** | Ayrı admin hesabı yoktur: aynı Firebase hesabı `admin_allowlist/{uid}` ile (yalnızca Console) yetkilenir; kullanıcı kendini admin yapamaz (testli) |
| E10 | **Android doğrulaması** | Android kodu yerelde derlenemedi (bu ortamda `dl.google.com` erişimi yok); derleme ve birim testleri **yalnızca GitHub Actions'ta** doğrulanır. Android'in Firebase emülatörüne/canlıya karşı çalıştırıldığı iddia edilmez |
| E11 | **App Check kapalı olabilir** | Yapılandırılmadıysa (SETUP 12) anonim hesap açarak kötüye kullanım sınırlanamaz (B-2) |

## F. Aşama 4 (mesajlaşma): bilinen sınırlar
Aşama 4'te `firestore.rules` **değiştirilmedi**. Gönderme, gelen kutusu, engelleme ve raporlama Aşama 2 kurallarının üstünde çalışır;
emülatör entegrasyon testleri (TEST_REPORT_STAGE4) bu kuralların gerçek istemci kodu ile birlikte çalıştığını gösterir.

| # | Konu | Gerçek durum |
|---|---|---|
| F1 | **Gönderen oturum kimliği belgede durur** | `messages.senderSession` alıcı tarafından okunabilir (B-1). Arayüz modelleri (`MessageView`, `InboxMessage`) bu alanı **taşımaz**, yani normal kullanımda görünmez; ancak alıcı kendi tarayıcı/ağ araçlarıyla ham belgeyi okuyabilir. Bu bir anonim Firebase UID'sidir (gerçek kimlik değil); tam gizleme sunucu gerektirir |
| F2 | **İçerik filtresi atlatılabilir** | Küfür/spam denetimi yalnızca istemcidedir; kelime listesi bilerek kısadır (yanlış pozitif riski). Boşluklu yazım ("f u c k"), farklı yazım/dil ve sembol karışımı geçebilir. Değiştirilmiş istemci filtreyi hiç çalıştırmaz. Asıl koruma raporlama, engelleme ve yönetici moderasyonudur |
| F3 | **Hız sınırı oturum bazlıdır** | 20 sn / günde 30 sınırı kurallarla zorlanır (sunucu zamanı; istemci saatini oynatma testlidir). Yeni anonim oturum açan kişi sayacı sıfırlar (B-2); IP sınırı Spark'ta yoktur. App Check açılmalıdır |
| F4 | **Engelleme oturum bazlıdır** | Engellenen kişi tarayıcı verisini silip yeni anonim oturum alırsa tekrar yazabilir. Engellenen kişiye nedeni söylenmez (genel "gönderilemedi" mesajı). **Mesajı silmek engeli kaldırmaz ama engeli kaldırma yolunu da kapatır:** engeli kaldırma işlemi mesajın gönderen oturumunu mesajdan çözer; mesaj silinmişse "engeli kaldır" çalışmaz. Engellenenler listesi ekranı yoktur (sonraki aşama önerisi) |
| F5 | **Raporların incelenmesi yok** | Raporlar delil kopyasıyla (`bodySnapshot`, `senderSession`) kaydedilir; inceleme/işlem arayüzü Aşama 8'dedir. O zamana kadar raporlar yalnızca Console'dan görülür |
| F6 | **Hikâye kartı** | Kart, anonim mesajın METNİNİ ve alıcının yanıtını içerir; alıcı paylaşmayı kendisi seçer. Karta gönderen kimliği yazılmaz. Mesajın gönderen tarafından alıntılanıp paylaşılmasına teknik engel yoktur |
| F7 | **Gönderen ipuçları** | Yalnızca kaba kategoriler (cihaz/işletim sistemi/tarayıcı/ekran sınıfı/kaynak), `client_reported` (doğrulanmamış). IP, tam user-agent, konum, parmak izi YAZILMAZ (kurallar alan beyaz listesiyle reddeder). Bölge ipucu (`regionConsent`) hiç gönderilmez. Premium olmayan alıcı ipuçlarını okuyamaz (testli); Premium ekranı Aşama 5–6'dadır |
| F8 | **E-posta doğrulaması zorunlu değil** | Karar: gönderenler için hiç gerekmez; alıcılar için ilk sürümde engelleyici değildir. Doğrulanmamış hesap mesaj alır; profil ve gelen kutusunda hatırlatma gösterilir |
| F9 | **Gelen kutusu sınırı** | En yeni 200 mesaj dinlenir (sayfalama yok). Daha eski mesajlar arayüzde görünmez (silinmez) |
| F10 | **Mesaj silme ve ilişkili kayıtlar** | Silme mesajı ve ipucunu kaldırır; mesaja bırakılmış rapor/engel kayıtları (delil) kalır. Alıcı silince başkasının tepkileri (varsa) kalır (E2) |
| F11 | **Android** | Gönderme yoktur (web bağlantısı). Gelen kutusu + kart derlemesi CI'da doğrulanır; cihazda/emülatörde ELLE denenmedi, kart Bitmap çizimi JVM'de test edilemez (yalnızca metin yerleşimi testlidir) |
| F12 | **Kural kaynaklı reddetme nedeni gösterilmez** | Gönderen "engellendin mi, sınıra mı takıldın, alıcı mı kapalı" ayrımını öğrenemez (gizlilik). Bu, dürüst kullanıcı için daha az açıklayıcı hata demektir |

## G. Aşama 5 (ziyaretçi analitiği): bilinen sınırlar
Kurallar değişmedi; sınırlar Aşama 2'deki tasarımdan ve istemci tabanlı olmaktan gelir. Hiçbiri güvenliymiş gibi sunulmaz.
- **G1. Tüm sayılar doğrulanmamıştır.** Kategoriler ziyaretçinin tarayıcısının beyanıdır (`trust = client_reported`); user-agent ve `Referer`
  taklit edilebilir. Arayüz bunu her ekranda yazar. Kesin sayı veya kimlik iddiası yoktur.
- **G2. Şişirme.** Her yeni anonim oturum yeni bir kayıt üretir; oturumlar ucuzdur. "Farklı ziyaretçi oturumu" **kişi sayısı değildir**.
  Sayaç artışı kural gereği ≥30 sn ve ≤50 ile sınırlıdır, ama yeni oturumla aşılır (B-2 ile aynı sınıf). Kötü niyetli biri tek profile
  sahte kayıt yığabilir (her biri ayrı belge; kota/maliyet riski B-4'te).
- **G3. Sahibin kendi ziyareti.** Sahibi kendi bağlantısını **kayıtsız/başka tarayıcıda** açarsa ziyaret sayılır (oturumundan ayırt edilemez).
  Yalnızca aynı tarayıcıda kayıtlı oturum açıkken atlanır.
- **G4. Kimlik gösterilmez.** Web'de ziyaretçi her zaman anonim oturumdur; `visitorUid` hiç yazılmaz. Kurallar `visitorUid`'yi yalnızca
  kayıtlı + `showAsVisitor=true` ziyaretçiye izin verir, ama bu aşamada bu yol **kullanılmıyor** ve arayüz kimlik göstermez.
  Kayıtlı kullanıcıların "gerçek ziyaretçi" gösterimi bu aşamanın kapsamı dışındadır.
- **G5. Premium kilidi kural düzeyindedir.** Premium olmayan sahibin `visits` sorgusu reddedilir (arayüz "kilitli" gösterir); kilit açma yalnızca
  yönetici/Console ile (`premium_entitlements` veya geliştirme ortamında `admin_settings/public.premiumDevMode`) yapılır. Kullanıcı
  kendini yükseltemez (testle kanıtlandı). Kayıt YAZMA Premium'a bağlı değildir; yani Premium olmayan sahip de kayıt biriktirir (ama göremez).
- **G6. Dondurulmuş/askıdaki hesap.** Profil "closed" döner, kayıt yazılmaz (kural da reddeder). Dondurulmuş sahip için Premium kapısı
  `userActive` ile kapanır; istatistikler dondurma süresince görünmez.
- **G7. Saklama.** Kayıtlar `expireAt` ile ~180 gündür; **TTL ilkesi dağıtılıp canlıda doğrulanmadıkça silindiği iddia edilmez** (SETUP 11). Hesap silme akışı
  ziyaret kayıtlarını silemez (kurallar silmeyi yalnızca listeleyebilen/Premium sahibe pratikte açar); kalan kayıtlar TTL ile düşer.
  Sahibi Premium iken "Ziyaret kayıtlarımı sil" ile hepsini silebilir.
- **G8. `analytics_daily` kullanılmadı.** İstatistik, `visits` kayıtlarının istemcide toplanmasıyla üretilir (en fazla 2000 kayıt; aşılırsa
  arayüz "kısmen" uyarısı verir). Sunucu tarafı toplulaştırma (Cloud Functions) Spark'ta yok.
- **G9. Gün sınırı.** Gün anahtarı kural gereği UTC'dir; Türkiye saatinde "bugün" ile birkaç saat kayabilir. İstemci saati gün sınırında
  sapmışsa kayıt sessizce reddedilebilir (analitik hatası kullanıcıya yansıtılmaz).
- **G10. Android** ziyaret kaydı yazmaz; yalnızca görüntüler. Android ↔ Firebase gerçek bağlantıyla denenmedi.

## H. Aşama 6 (Premium): bilinen sınırlar
Kurallar değişmedi; Premium kapıları Aşama 2'de kuruldu ve bu aşamada testlerle doğrulandı.
- **H1. Tek gerçek yetki kuraldır.** İstemci (web/Android) `premium` değerini yalnızca arayüz için hesaplar. İstemci değiştirilse bile
  Premium'a bağlı okuma/yazmalar (`visits`, `message_hints`, `p_*` tema, Premium `games`) kurallarca reddedilir (testle: istemci kararı = kural kararı).
- **H2. Geliştirme modu.** `admin_settings/public` Console/yönetici tarafından yazılır; `environment` istemciden değişmez. Yanlışlıkla
  `production` projesinde `premiumDevMode=true` olsa bile etkisizdir. **Üretim projesinde `environment` değerinin `production` olduğunu
  kurulumda sizin doğrulamanız gerekir** (canlı proje bu oturumdan görülemez). Emülatör testlerinde `development` kullanılır.
- **H3. Ödeme yok.** `source='billing'` rezervdir ve yazılamaz. Gelecekte Play Billing/web ödeme, **sunucu tarafı doğrulama** olmadan
  güvenle bağlanamaz (Spark'ta sunucu yok). `EntitlementProvider` soyutlaması yalnızca arayüz sınırıdır.
- **H4. Ipuçları dürüst ama zayıf.** Gönderen ipuçları gönderenin tarayıcı beyanıdır (taklit edilebilir); kimlik/konum değildir. Gönderim
  "zaman dilimi" yalnızca `sentAt` zaman damgasının yerel saatten kaba sınıflandırmasıdır; ayrı bir saat dilimi alanı toplanmaz.
  Gönderenin ham anonim oturum UID'si `message_hints` belgesinde durur (B-1) ama hiçbir istemci katmanı onu kopyalamaz.
- **H5. "Sınırsız erişim"** ürün kararıdır; kural zorlamaz. Bu aşamada ücretsiz kullanıcıya ek kısıt uygulanmadı (gelen kutusu herkese son 200 mesajı gösterir).
  Gelen kutusu **filtre arayüzü** UI katmanıdır; cihaz/kaynak filtreleri dayandığı ipucu verisi kural düzeyinde Premium'dur.
- **H6. Süresi dolan Premium.** Mevcut `p_*` tema profilde kalır (başkaları görmeye devam eder); yeni `p_*` seçilemez. Ziyaret kayıtları ve ipuçları
  yazılmaya devam eder ama Premium olmayan sahip okuyamaz.
- **H7. Premium oyun vitrini.** Premium olmayan kullanıcı Premium oyunların başlığını bile okuyamaz (kural). → Aşama 7'de `game_catalog` ile çözüldü (bkz. I).
- **H8. Android:** oyun/paket servisi Aşama 6'da yoktu → Aşama 7'de eklendi; Android Firebase bağlantısı gerçek/emülatörle denenmedi.

## I. Aşama 7 (Oyun Merkezi): bilinen sınırlar
Kural değişiklikleri geriye dönük uyumludur (271 eski test aynen geçer; +11 yeni = 282).
- **I1. Vitrin ayrı koleksiyonda.** `game_catalog/{slug}`: giriş yapmış herkes `enabled==true` belgeleri okur (başlık, kısa açıklama, kademe); **soru içeriği yoktur** (kural `questions` alanını reddeder). Asıl içerik `games/{paket}` yalnızca Premium'a açıktır. Kilitli paketin içeriği, istemci değiştirilse bile okunamaz (testli).
- **I2. Yerleşik 5 ücretsiz mod** (`truth_or_dare, know_me, confessions, flags, first_impression`) kural içinde sabit kimliklerdir: `games` belgesi seed edilmeden çalışır, **yönetici tarafından kapatılamaz/gizlenemez**. Kapatmak için kural/istemci sürümü gerekir.
- **I3. Firestore yerleşik paket ipucunu GİZLEYEMEZ**, yalnızca geçersiz kılar veya yeni paket ekler (sorgu yalnız etkin belgeleri döndürür). Yeni (yalnız Firestore) paket devre dışı bırakılınca vitrinden kalkar.
- **I4. Konuk kimliği.** Cevap belge kimliği = konuğun anonim oturum UID'sidir; sahibin istemcisi teknik olarak görebilir ama arayüzde/hikâye kartında **gösterilmez** (testli). Yeni anonim oturum açan biri "kişi başı tek yanıt" kuralını aşabilir (B-2 sınıfı).
- **I5. Sahip durumu.** Kurallar cevap oluştururken sahibin dondurulmuş/askıda olduğunu denetlemez (rule içinde ek `get` maliyeti/döngüsü); kapalı oturum istemci aramasıyla "kullanılamaz" gösterilir. Var olmayan/kapalı/silinmiş oturum izin hatasıyla aynıdır; ayrım yapılamaz (bilgi sızdırmamak için de iyidir).
- **I6. Filtreler istemcidedir.** İstem/yanıt içerik filtresi (küfür, bağlantı, iletişim bilgisi) atlatılabilir; kural yalnızca uzunluk/şekil denetler.
- **I7. Paket içeriği biçimi.** Premium paket soruları "TR ‖ EN" tek dizgedir. İçe aktarma **elle**dir (`firebase/seed/games.premium.json` → Console); yönetici arayüzü Aşama 8'dedir.
- **I8. Android'de konuk cevaplama YOKTUR** (tasarım kararı, Aşama 4'ten beri): Android yalnızca sahip tarafıdır (oyun başlat, bağlantı paylaş, cevapları oku/sil/kapat, hikâye kartı). Anonim cevap web bağlantısıyla verilir. Android↔Firebase gerçek/emülatörle denenmedi.
- **I9. Oturum kimliği** 20 karakterli rastgele dizgidir; bağlantıyı bilen kapalı olmayan oturuma cevap yazabilir (tasarım; spam sınırı yok, B-sınıfı).

## J. Aşama 8 (Super Admin paneli): yetki modeli ve bilinen sınırlar
Kural değişikliği tek ve geriye dönüktür: `admin_audit_logs.action` listesine **`message_view`** ve **`user_view`** eklendi (282 + 5 yeni test; eski testler aynen geçer).
**Yetki modeli.** Admin = `admin_allowlist/{uid}` belgesi vardır (yalnızca Console'dan eklenir; istemci/panel yazamaz). Panel ayrı Hosting sitesidir (`dist/admin`);
kullanıcı uygulaması paketinde admin bağlantısı/kodu YOKTUR (test: kaynak taraması + E2E). Panel erişimi üç katmanlıdır: oturum → allowlist belgesi → **Firestore Rules**
(her okuma/yazma). Arayüz yalnızca kolaylıktır; devre dışı bırakılsa bile kurallar yetkisiz işlemi reddeder (entegrasyon testi: normal kullanıcı hiçbir yönetim işlemini yapamaz).
**Kritik işlemler** (hesap durumu, Premium, ayarlar, oturum engeli) kurallarla ayrıca son 5 dk içinde **yeniden kimlik doğrulama** ve aynı batch'te eşleşen **audit kaydı** ister.

**Yöneticinin görebildikleri (gizlilik sınırı).** Anonim mesajın içeriği, zamanı, alıcı UID/kullanıcı adı, gönderenin **rastgele anonim oturum kimliği** ve gönderenin
tarayıcısının beyan ettiği kaba ipuçları (cihaz/OS/tarayıcı/ekran sınıfı, kaynak; izin verilmişse dil + saat dilimi). **Görülemeyenler/toplanmayanlar:** IP adresi, kesin konum,
parmak izi, e-posta (Auth'ta; Firestore'da yok), gönderenin kalıcı kimliği. Panel, **SUNUCU VERİSİ** (kurallarla zorlanan/sunucu zamanlı) ve **İSTEMCİ BEYANI** (`client_reported`) alanlarını rozetle ayırır.

- **J1. Okuma audit'i en iyi çabadır.** Mesaj/hesap incelemesi `message_view`/`user_view` olarak yazılır, fakat kurallar bir OKUMANIN kayıt bırakmasını zorlayamaz (sunucu yok); değiştirilmiş bir istemci kayıt bırakmadan okuyabilir. **Yazma/moderasyon audit'i ise kuralla zorunludur.**
- **J2. Allowlist'teki her admin tam yetkilidir** (rol ayrımı yok; kısmi yetki Aşama 10 kapsamıdır). Admin kendi hesabına durum işlemi uygulayamaz (istemci engeli); kuralda bu ayrım yoktur.
- **J3. İçerik kaldırma geri alınamaz:** gövde `[removed]` ile ezilir. Rapordaki `bodySnapshot` delili ise değişmeden kalır (rapor kaydı admin tarafından yalnızca durum/karar alanlarıyla güncellenir).
- **J4. "Gönderen engeli" OTURUM bazlıdır.** Gönderen anonimdir; yeni anonim oturum açan engeli aşabilir. Hesap işlemleri (askıya alma/yasaklama) yalnızca kayıtlı kullanıcılar içindir. Kullanıcının kendi "dondurması" yöneticiden bağımsızdır (kullanıcı geri açabilir); yönetici işlemi askıya alma/yasaklamadır.
- **J5. Aramalar sınırlıdır:** mesaj metin araması son 200 kayıt üzerinde istemcide yapılır (Firestore tam metin araması yok); kullanıcı araması ad ÖNEKİ veya tam UID iledir. İstatistikler (ziyaret/aktivite/mesaj) örnekleme üzerindedir ve ziyaret/aktivite/ipucu verileri istemci beyanıdır.
- **J6. Sayımlar** `getCountFromServer` ile alınır; okunamazsa "—" gösterilir. Büyük koleksiyonlarda kota (Spark) tüketebilir.
- **J7. `maintenance` ve `announcement` bayrakları** yalnızca saklanır/yönetilir; kullanıcı istemcileri bunları henüz zorunlu uygulamaz (bilgi amaçlı).
- **J8. Oyun yönetimi:** yerleşik 5 ücretsiz mod panelden yönetilemez (kural düzeyinde sabit). Tohum içe aktarma istemcide doğrulanır ve her paket kendi atomik batch'inde yazılır; yarıda kesilirse bazı paketler yazılmış olabilir (tekrar çalıştırmak güvenlidir, idempotent).
- **J9. Admin Android'de YOKTUR** (tasarım). Panel Türkçe tek dillidir (operatör aracı).
- **J10. Gerçek Firebase'e karşı denenmedi:** `shadow-dfb6f` canlı projesinde panel, allowlist ve kurallar doğrulanmadı; yalnızca emülatör.

## K. Aşama 9 (Android tamamlama): bilinen sınırlar
Firestore kuralları **değişmedi** (287 test aynen geçer). Android'de yeni özellikler mevcut kurallarla çalışır.
- **K1. Misafir akışı: web'e güvenli geçiş (uygulama içi anonim oturum YOK).** Android anonim Firebase oturumu açmaz (sözleşme testi: kaynakta `signInAnonymously` yok). Başkasının profiline/oyununa anonim mesaj/yanıt vermek için kullanıcı
  "SHADOW bağlantısı aç" ekranında bağlantı veya kullanıcı adı girer; uygulama yalnızca **kendi sitemizin** adresini kabul eder (`PUBLIC_BASE_URL` ana makinesi + port), kullanıcı bilgisi/yanlış ana makine/şema reddedilir ve tarayıcıya verilen adres **temelden yeniden kurulur**
  (sorgu/parça aktarılmaz; açık yönlendirme yok). Anonim gönderim/yanıt tek denetlenmiş yolda (web) kalır; "kişi başı tek yanıt" ve diğer Aşama 4/7 sınırları (B-2 sınıfı) aynen geçerlidir.
  Gelen bağlantıları uygulamanın otomatik açması (App Links) kurulmadı: `assetlinks.json` doğrulaması gerçek alan adı/imza gerektirir (bkz. K6).
- **K2. Uygulama içi bildirimler** (`notifications`): yalnızca admin oluşturur (panelden "Bildirim gönder", audit'li); kullanıcı okur, "okundu" işaretler ve siler (kurallar `read` dışı alanı değiştirtmez). **Anlık/arka plan bildirimi YOKTUR** (FCM sunucu/anahtar gerektirir); bildirim yalnızca uygulama açıkken listede görünür. "Sistem bildirimleri" tercihi kapalıysa dinleme hiç başlatılmaz.
  Not: `notifyMessages`/`notifyGames` tercihleri kaydedilir ancak şu an yalnızca bilgi amaçlıdır (gelen kutusu rozeti her zaman görünür).
- **K3. Paket gizliliği:** Android manifesti yalnızca `INTERNET` izni ister; konum, telefon durumu, reklam kimliği, depolama, kişiler, kamera, mikrofon yok. Kaynakta parmak izi/reklam kimliği/konum API'si yok; IP bilgisi yalnızca `TelemetryReporter` içinde, `ipwho.is` üzerinden alınır (Aşama 11, bkz. M; sözleşme testi: `PackagePrivacyTest`). Hikâye kartı `FileProvider` ile önbellekten paylaşılır.
- **K4. Android'de admin kodu yok:** kaynakta `admin_allowlist`, `admin_audit_logs`, `sender_bans`, `security_events`, `analytics_daily` geçmez; `admin_settings` yalnızca herkese açık `public` belgesi (Premium geliştirme modu hesaplaması) okunur. Yetki yine kurallardadır.
- **K5. Hâlâ doğrulanmadı:** Android ↔ canlı Firebase, gerçek cihaz/emülatör, Compose arayüz testleri, erişilebilirlik (TalkBack) ve çok boyutlu ekran denetimi yapılmadı; Android doğrulayıcısı CI birim testleridir. Android kayıt anında `locale`'i cihaz dilinden alır; uygulama içinde dil seçici yoktur.
- **K6. Yapılmayanlar (bilinçli):** App Links/derin bağlantı, FCM/arka plan bildirimi, uygulama içi anonim gönderim, Play Billing, App Check (Play Integrity) — hepsi sunucu/anahtar/yayın kimliği gerektirir (Aşama 10 yayın rehberi).


## L. Aşama 10 (güvenlik gözden geçirme ve yayın hazırlığı): bütüncül özet

### L1. Bu aşamada bulunup giderilenler
| # | Bulgu | Düzeltme |
|---|---|---|
| 1 | TTL ilkeleri yalnızca elle (Console) açılabiliyordu; unutulursa gizlilik taahhüdü (180/365 gün saklama) sessizce boşa çıkardı | `firestore.indexes.json` `fieldOverrides` ile `visits`, `user_activity`, `security_events` için `expireAt` TTL; `preflight.mjs` yokluğunda CI'ı düşürür |
| 2 | Hosting'te Content-Security-Policy yoktu (XSS'e karşı ikinci savunma hattı) | Her iki hedefe CSP: `script-src` yalnızca kendi kaynağı + reCAPTCHA/Google, `unsafe-eval` yok, script için `unsafe-inline` yok, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`. E2E, gerçek CSP altında tarayıcı konsolunda ihlal olmadığını doğrular |
| 3 | Android'de `PUBLIC_BASE_URL` boşken bağlantı üretimi/çözümü bozuk adres (`/kullanici`) üretebilirdi | `SharedLinks.parse` boş taban adreste hiçbir bağlantıyı kabul etmez; birim testi eklendi |
| 4 | Yayın öncesi hata (yanlış `VITE_USE_EMULATORS`, takipteki `.env`/`google-services.json`/servis hesabı/keystore, rules'ta token-claim admin) yalnızca insan dikkatine bağlıydı | `scripts/preflight.mjs` (CI'da `--ci`, yerelde tam mod) |
| 5 | Sorgu↔bileşik indeks eşlemesi belgelenmemişti (emülatör indeksi zorlamaz; eksik indeks yalnızca canlıda patlar) | L4'te elle denetim tablosu |

### L2. Yetki ayrımı (özet)
- **Kullanıcı uygulamaları (web `dist/app`, Android):** yalnızca kendi verisi; admin koleksiyonları (`admin_*`) paketlerde yoktur (web paketi + Android `PackagePrivacyTest` ile denetlenir; iki i18n metni dışında `admin_allowlist` geçmez).
- **Admin paneli (`dist/admin`, ayrı Hosting sitesi):** yetki **yalnızca** `admin_allowlist/{uid}` belgesinin varlığıdır (token claim ASLA); her yazma aynı batch'te `admin_audit_logs` kaydı zorunlu; kritik işlemler ek olarak son 5 dk içinde yeniden kimlik doğrulama ister.
- **Anonim gönderici:** yalnızca mesaj/ipucu/oyun cevabı oluşturur; kayıtlı hesaba dönüşemez, kimliği alıcıya hiçbir yüzeyde gösterilmez.
- **Premium:** kullanıcı kendini yükseltemez; ödeme yoktur; geliştirme modu yalnızca `environment == 'development'` projelerinde etkilidir.

### L3. Veri minimizasyonu (özet)
IP, kesin konum, parmak izi, tam user-agent, gönderen kimliği toplanmaz/saklanmaz. Ziyaret/aktivite/güvenlik kayıtları kaba kategoridir ve `client_reported` etiketlidir; süreli (TTL) silinir.

### L4. Sorgu → bileşik indeks denetimi (elle; emülatör doğrulamaz)
| Sorgu (kaynak) | Gereken | Durum |
|---|---|---|
| `messages` where recipientUid + orderBy createdAt desc (web/Android gelen kutusu) | bileşik | indekste var |
| `messages` (admin filtreleri: modStatus/recipientUid/… + createdAt) | bileşik | indekste var (admin 8) |
| `message_reports` where status + orderBy createdAt; where messageId | bileşik / tek alan | var / otomatik |
| `message_hints` where recipientUid (+ sentAt) | bileşik | var |
| `visits` where profileUid (limit) ; admin orderBy lastAt | tek alan / otomatik | otomatik |
| `user_activity`, `security_events`, `admin_audit_logs` orderBy ts/at | tek alan | otomatik; filtreli sürümler indekste |
| `users` orderBy usernameLower + aralık (admin arama) | tek alan | otomatik |
| `notifications` where uid; `blocked_users` where ownerUid; `game_sessions` where ownerUid; `game_catalog` where enabled; `games` where enabled(+tier) | tek alan eşitlik / bileşik | otomatik / `games` indekste var |
**Sınır:** bu denetim elle yapılmıştır; canlıda eksik indeks `failed-precondition` hatasında verilen bağlantıyla tamamlanmalıdır (Console hata bağlantısı).

### L5. Bilinçli kapsam dışı / bilinen sınırlar (tüm aşamalar, tek yerde)
1. **Sunucu tarafı zorlama yok (Spark, Cloud Functions yok):** hız sınırı, kota, küfür/spam filtresi istemci+kurallar düzeyindedir; kararlı bir saldırgan anonim hesap üreterek bunları aşabilir. Tek gerçek önlem App Check (B-2) — Android'de App Check **yok**.
2. **Gizli/dolaylı veri:** `client_reported` alanları doğrulanamaz; rapor/analitik güven göstergesi bunu açıkça belirtir.
3. **Ödeme yok:** Premium yalnızca yönetici/dev ile verilir; Play Billing/ödeme akışı kapsam dışıdır.
4. **Push bildirimi (FCM), App Links/derin bağlantı, Android App Check, Android UI/cihaz testi, sürüm imzalama/Play Store:** yok (K).
5. **Çok yöneticili eşzamanlı düzenleme çözümü yok** (son yazan kazanır; her şey audit'lenir).
6. **Silinmeyen kayıtlar:** başkalarının oluşturduğu kayıtlar (ziyaret, tepki, cevap) hesap silince yalnızca TTL ile düşer (E2/G7).
7. **KVKK/GDPR hukuki metinleri:** şablondur; hukuki danışmanlık yerine geçmez (D). Veri sorumlusu/iletişim bilgisi sizin tarafınızdan doldurulmalıdır.
8. **Yedekleme/geri yükleme:** Spark'ta otomatik yedek yok; dışa aktarma (export) Blaze gerektirir → kapsam dışı.
9. **Yük/performans/kota testi canlıda yapılmadı** (50K okuma / 20K yazma / gün sınırları belgelidir, ölçülmedi).
10. **Canlı Firebase'e karşı hiçbir test çalıştırılmadı** (bu oturumun erişimi yok); emülatör ≠ canlı (indeks, App Check, TTL, kota farkları).

## M. Aşama 11 (telemetri, IP izleme, NGL arayüzü): yetki modeli ve bilinen sınırlar

**Kararın kaydı:** Aşama 2–10'da "IP/konum toplanmaz" ilkesi vardı. Aşama 11'de proje sahibinin açık talebiyle yönetici için **IP, yaklaşık konum, ISP, cihaz/tarayıcı/ekran ve işlem geçmişi** toplanır. Aydınlatma metni (`privacyPolicy.body`, sürüm `0.2-taslak`) buna göre güncellendi; **yayından önce hukuki inceleme zorunludur** (KVKK: işleme amacı, saklama süresi, yurt dışına aktarım — IP servisi, açık rıza/aydınlatma).

| # | Konu | Durum / sınır |
|---|---|---|
| M1 | **IP kaynağı** | Spark'ta sunucu olmadığından IP, ziyaretçinin tarayıcısı/uygulaması tarafından **üçüncü taraf `ipwho.is`** servisine sorulur. Bu servis ziyaretçinin IP'sini görür (kaçınılmaz). **Veri istemci beyanıdır**: VPN/vekil/özel istemciyle sahtelenebilir; "SUNUCU VERİSİ" değildir ve panelde "İSTEMCİ BEYANI" rozetiyle gösterilir. Servis erişilemezse alanlar `bilinmiyor` olur. Servis kotası/ücretsiz kullanım koşulları canlıda doğrulanmalıdır. |
| M2 | **Görünürlük** | `client_sessions`, `client_events`, `message_telemetry` **yalnızca admin okur** (kurallar + testler). Mesaj alıcısı gönderenin IP/cihazını **göremez**; alıcıya yalnızca (Premium) kaba ipuçları gösterilir. NGL'deki "Kim gönderdi?" yalnızca bu kaba, doğrulanmamış ipucudur. |
| M3 | **IP engeli** | `ip_bans/{sha256(ip)}`: admin + yeni kimlik doğrulama + audit. Engelli `ipKey` ile mesaj batch'i **kurallarca reddedilir**, ancak `ipKey`'i istemci bildirir → kararlı saldırgan (VPN, başka ağ, özel istemci) atlar. Üye girişi/kayıt IP'ye göre engellenmez. Gerçek IP engeli için sunucu/Cloud Functions/Cloud Armor gerekir (Spark dışı). |
| M4 | **Saklama** | Üç koleksiyonda `expireAt` ≈ 90 gün; TTL ilkeleri `firestore.indexes.json`'dadır. Admin "Eski logları temizle" ile elle de siler (tek seferde ≤~450 kayıt). Silme audit'lidir (`logs_clear`); audit ve `security_events` kayıtları silinemez. |
| M5 | **Maliyet (Spark)** | Her sayfa görüntülemesi 1 olay yazısı, oturumda ≥30 sn arayla 1 güncelleme: yoğun trafikte günlük 20K yazma kotasını tüketebilir. Telemetri hatası uygulamayı bozmaz; kota dolarsa tüm yazmalar (mesaj dahil) etkilenir. Canlıda ölçülmedi. |
| M6 | **Kayıt kapatma / bakım / duyuru** | `registrationsOpen=false` → kurallar yeni `users` belgesi oluşturmayı reddeder (istemci ayrıca anlaşılır mesaj verir). Bakım modu **yalnızca uyarı şeridi** gösterir, işlem engellemez. Duyuru kullanıcı uygulamasında şeritle görünür. |
| M7 | **Yönetici sınırları** | E-posta adresi Firestore'da tutulmaz → yönetici şifre sıfırlayamaz ve Firebase Auth hesabını silemez (Admin SDK gerekir); yalnızca askıya alır/yasaklar. "Doğrudan sistem mesajı" = uygulama içi bildirim (FCM yok). |
| M8 | **Android** | Oturum açılınca bir kez `client_sessions` yazılır (IP/OS/ekran). Misafir (oturumsuz) Android ziyaretçisi telemetri yazmaz (anonim oturum açılmaz). Android'de sayfa/olay günlüğü yok. Derlemesi CI'dadır; cihazda doğrulanmadı. |
| M9 | **CSP** | `connect-src` içine `https://ipwho.is` eklendi. Canlıda reCAPTCHA/App Check ile birlikte konsolda CSP ihlali görülürse ilgili ana makine eklenmelidir. |
| M10 | **Yol anonimleştirme** | Telemetri yolunda kullanıcı adı tutulmaz (`/u/:profil`); oyun oturum kimliği (`/g/<id>`) tutulur. |
