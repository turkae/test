# Aşama 2 — Firestore Rules test raporu

> Bu dosya `scripts/test-report.mjs` ile **gerçek test çıktısından** üretilir (elle yazılmaz).
> Çalıştırma: `cd shadow/firebase && npm run test:rules:json && node scripts/test-report.mjs`

- Ortam: Firebase Firestore Emulator (`firebase emulators:exec`), `@firebase/rules-unit-testing`, demo proje `demo-shadow`
- Toplam: **271** test · geçen: **271** · kalan: **0**
- `assertFails` yalnızca `permission-denied` hatasını kabul eder; başka nedenle (ör. sözdizimi) başarısız olan negatif test geçmez.

| Dosya | Test | Geçen | Başarısız |
|---|---|---|---|
| `admin.rules.test.ts` | 41 | 41 | 0 |
| `analytics.rules.test.ts` | 37 | 37 | 0 |
| `baseline.rules.test.ts` | 24 | 24 | 0 |
| `games.rules.test.ts` | 22 | 22 | 0 |
| `messages.rules.test.ts` | 70 | 70 | 0 |
| `premium.rules.test.ts` | 27 | 27 | 0 |
| `users.rules.test.ts` | 50 | 50 | 0 |

## Ayrıntı

### admin.rules.test.ts

**admin_allowlist** (7/7)

- ✅ admin kendi kaydını okuyabilir
- ✅ normal kullanıcı admin kaydını okuyamaz
- ✅ liste alınamaz (admin dahil)
- ✅ kimse yazamaz: kullanıcı kendini ekleyemez
- ✅ kimse yazamaz: admin bile (yalnızca Console)
- ✅ sahte admin claim'i allowlist'e yazdıramaz
- ✅ anonim ve girişsiz okuyamaz

**sahte admin claim'i (admin:true, role:admin...) yetki VERMEZ** (6/6)

- ✅ audit loglarını okuyamaz/yazamaz
- ✅ özel admin ayarlarını okuyamaz, ayarları değiştiremez
- ✅ kullanıcı listesini okuyamaz, başkasının durumunu değiştiremez
- ✅ kendine Premium veremez
- ✅ mesajları okuyamaz
- ✅ admin kapsamlı toplulaştırma yazamaz

**admin_audit_logs** (6/6)

- ✅ admin kayıt ekleyebilir ve okuyabilir
- ✅ kayıt güncellenemez veya silinemez (append-only)
- ✅ başka admin adına kayıt yazılamaz
- ✅ sahte zaman damgası reddedilir
- ✅ bilinmeyen eylem ve fazla alan reddedilir
- ✅ admin olmayan okuyamaz/yazamaz

**audit log olmadan kritik işlem YAPILAMAZ** (14/14)

- ✅ audit'li batch ile kullanıcı askıya alınabilir
- ✅ tek başına (audit kaydı olmadan) durum değişikliği reddedilir
- ✅ auditId'siz durum değişikliği reddedilir
- ✅ eski (önceden var olan) audit kaydı yeniden kullanılamaz
- ✅ başka hedef için yazılmış audit kaydı geçersizdir
- ✅ audit kaydı batch'te yoksa (yalnızca auditId uydurulmuş) reddedilir
- ✅ sonradan audit yazmak işe yaramaz: işlem ayrı, audit sonra
- ✅ yeniden kimlik doğrulaması eski admin kritik işlem yapamaz
- ✅ admin 'frozen' durumunu (yalnızca kullanıcı) ya da geçersiz durumu veremez
- ✅ admin kullanıcı belgesinde durum dışı alan değiştiremez (ör. kullanıcı adı)
- ✅ admin olmayan kullanıcı audit kaydıyla bile başkasını yasaklayamaz
- ✅ kullanıcı kendi hesabını 'suspended' veya 'banned' yapamaz
- ✅ askıya alınan hesabı admin yeniden etkinleştirebilir
- ✅ sistemden silme = status 'deleted' (audit'li); belge fiziksel silinemez

**admin_settings** (8/8)

- ✅ her giriş yapmış oturum 'public' ayarı okuyabilir; girişsiz okuyamaz
- ✅ özel ayar belgelerini yalnızca admin okur
- ✅ kullanıcı public ayarı yazamaz (geliştirme bayrağı dahil)
- ✅ üretim ortamında dev Premium bayrağı AÇILAMAZ (admin dahil)
- ✅ environment alanı istemciden 'development'a çevrilemez
- ✅ bakım modu audit + yeniden kimlik doğrulama ile değişir; audit'siz ve bayat oturumla değişmez
- ✅ ayar belgesi istemciden oluşturulamaz/silinemez (Console)
- ✅ geliştirme ortamında dev bayrağı admin tarafından audit'li açılabilir

### analytics.rules.test.ts

**visits — oluşturma** (11/11)

- ✅ anonim ziyaretçi kategorik ziyaret kaydı oluşturur
- ✅ kayıtlı kullanıcı da (kimliksiz) ziyaret kaydı oluşturur
- ✅ girişsiz ziyaret yazamaz
- ✅ IP, konum, parmak izi, user-agent, kimlik alanları reddedilir
- ✅ kategori dışı değerler ve trust yükseltmesi reddedilir
- ✅ kimlik uydurma: başka oturum adına, yanlış id, yanlış gün reddedilir
- ✅ sayaç şişirilemez: count>1 ve sahte zaman reddedilir
- ✅ kendi profilini ziyaret kaydı oluşturamaz
- ✅ aktif olmayan hesabın profili için ziyaret yazılamaz
- ✅ profil sahibi ziyaret kaydını kapattıysa (trackVisits=false) yazılamaz — veri minimizasyonu
- ✅ aynı ziyaretçi/profil/gün için ikinci create reddedilir (yalnızca update yolu)

**saklama süresi (KVKK / TTL)** (2/2)

- ✅ ziyaret kaydı expireAt olmadan, çok uzun veya geçmiş süreyle yazılamaz
- ✅ aktivite (365 gün) ve güvenlik olayı (180 gün) için süre zorunlu ve sınırlıdır

**visits — 'Kim baktı?' kimliği yalnızca açık izinle** (4/4)

- ✅ anonim ziyaretçi visitorUid yazamaz
- ✅ izni açmamış kayıtlı kullanıcı visitorUid yazamaz
- ✅ showAsVisitor=true olan kayıtlı kullanıcı kendi kimliğini yazabilir
- ✅ başka birinin kimliği visitorUid olarak yazılamaz

**visits — güncelleme / silme / okuma** (6/6)

- ✅ ziyaretçi tekrar ziyaret sayacını +1 artırır (30 sn sonra)
- ✅ sayaç +1'den fazla artırılamaz; 30 sn dolmadan tekrar artırılamaz
- ✅ oturum süresi bir kez artarak yazılır; azaltılamaz; aralık dışı reddedilir
- ✅ başka ziyaretçi ve profil sahibi ziyaret kaydını güncelleyemez
- ✅ profil sahibi kendi profilinin ziyaret kayıtlarını siler; başkası silemez
- ✅ admin okuyabilir ama fiziksel silemez/değiştiremez

**analytics_daily** (5/5)

- ✅ admin global toplulaştırmayı yazar ve okur
- ✅ normal kullanıcı global kapsamı yazamaz/okuyamaz
- ✅ Premium sahip kendi kapsamını yazar/okur; Premium olmayan yazamaz; başkasının kapsamı yazılamaz
- ✅ negatif/aşırı sayılar, yanlış trust, uyumsuz id, sahte computedBy reddedilir
- ✅ silinemez; girişsiz/anonim erişemez

**user_activity** (4/4)

- ✅ kullanıcı kendi olayını yazar, kendi olaylarını okur/siler
- ✅ anonim oturum anonim mesaj olayını kendi UID'siyle yazar
- ✅ başkası adına olay yazılamaz; bilinmeyen tür ve ek alan reddedilir
- ✅ olaylar değiştirilemez; başkası okuyamaz/silemez; girişsiz yazamaz; admin okur

**security_events** (5/5)

- ✅ istemci kendi güvenlik olayını bildirir (anonim dahil)
- ✅ başkası adına, önceden 'reviewed', sahte trust veya ek alanla bildirilemez
- ✅ olayları yalnızca admin okur; kullanıcı kendi bildirdiğini bile okuyamaz
- ✅ kullanıcı olayı değiştiremez/silemez (kanıt silme/inceleme işaretleme)
- ✅ admin incelemeyi yalnızca audit'li işaretler; fiziksel silemez

### baseline.rules.test.ts

**Varsayılan reddet (tanımsız yollar)** (24/24)

- ✅ anonim istemci: bilinmeyen_koleksiyon okuma/yazma/silme/liste reddedilir
- ✅ anonim istemci: debug okuma/yazma/silme/liste reddedilir
- ✅ anonim istemci: config okuma/yazma/silme/liste reddedilir
- ✅ anonim istemci: admins okuma/yazma/silme/liste reddedilir
- ✅ anonim istemci: premium okuma/yazma/silme/liste reddedilir
- ✅ anonim istemci: isPremium okuma/yazma/silme/liste reddedilir
- ✅ anonim istemci: users_private okuma/yazma/silme/liste reddedilir
- ✅ anonim istemci: tmp okuma/yazma/silme/liste reddedilir
- ✅ giriş yapmış kullanıcı: bilinmeyen_koleksiyon okuma/yazma/silme/liste reddedilir
- ✅ giriş yapmış kullanıcı: debug okuma/yazma/silme/liste reddedilir
- ✅ giriş yapmış kullanıcı: config okuma/yazma/silme/liste reddedilir
- ✅ giriş yapmış kullanıcı: admins okuma/yazma/silme/liste reddedilir
- ✅ giriş yapmış kullanıcı: premium okuma/yazma/silme/liste reddedilir
- ✅ giriş yapmış kullanıcı: isPremium okuma/yazma/silme/liste reddedilir
- ✅ giriş yapmış kullanıcı: users_private okuma/yazma/silme/liste reddedilir
- ✅ giriş yapmış kullanıcı: tmp okuma/yazma/silme/liste reddedilir
- ✅ admin gibi görünen kullanıcı: bilinmeyen_koleksiyon okuma/yazma/silme/liste reddedilir
- ✅ admin gibi görünen kullanıcı: debug okuma/yazma/silme/liste reddedilir
- ✅ admin gibi görünen kullanıcı: config okuma/yazma/silme/liste reddedilir
- ✅ admin gibi görünen kullanıcı: admins okuma/yazma/silme/liste reddedilir
- ✅ admin gibi görünen kullanıcı: premium okuma/yazma/silme/liste reddedilir
- ✅ admin gibi görünen kullanıcı: isPremium okuma/yazma/silme/liste reddedilir
- ✅ admin gibi görünen kullanıcı: users_private okuma/yazma/silme/liste reddedilir
- ✅ admin gibi görünen kullanıcı: tmp okuma/yazma/silme/liste reddedilir

### games.rules.test.ts

**games — oyun tanımları** (4/4)

- ✅ giriş yapmış kullanıcı ücretsiz ve etkin oyunu okur; girişsiz okuyamaz
- ✅ devre dışı oyun kullanıcıya görünmez; admin görür
- ✅ kullanıcılar oyun tanımı yazamaz/silemez (premium oyunu ücretsize çevirme dahil)
- ✅ admin oyunu audit'li oluşturur/günceller; audit'siz, fazla soru ve silme reddedilir

**game_sessions** (9/9)

- ✅ kayıtlı kullanıcı ücretsiz oyun oturumu açar
- ✅ Premium olmayan kullanıcı Premium oyun oturumu AÇAMAZ; Premium kullanıcı açar
- ✅ dev modunda (development) Premium oyun herkese açık; üretimde değil
- ✅ devre dışı veya olmayan oyun için oturum açılamaz
- ✅ anonim, askıdaki ve başkası adına oturum açılamaz; kapalı başlatılamaz
- ✅ oturum bağlantısı (id) ile giriş yapmış herkes açık oturumu okur; kapalı oturumu yalnızca sahip
- ✅ oturum listesi yalnızca sahibine (sorguda ownerUid filtresiyle)
- ✅ yalnızca sahip oturumu kapatır; yeniden açamaz; başka alanı değiştiremez; başkası dokunamaz
- ✅ yalnızca sahip oturumu siler

**game_sessions/answers (konuk cevapları)** (5/5)

- ✅ anonim konuk açık oturuma cevap yazar
- ✅ girişsiz cevap yazamaz; kapalı oturuma yazılamaz; sahibi kendi oturumuna yazamaz
- ✅ başkası adına cevap, uzun/boş metin ve sahte zaman reddedilir
- ✅ cevap değiştirilemez; konuk başkalarının cevabını okuyamaz; sahibi hepsini okur
- ✅ cevabı konuk veya oturum sahibi siler; üçüncü kişi silemez

**notifications** (4/4)

- ✅ kullanıcı kendine veya başkasına bildirim OLUŞTURAMAZ (sahte bildirim riski)
- ✅ admin audit'li bildirim gönderir; audit'siz veya okunmuş olarak gönderemez
- ✅ alıcı okur, okundu işaretler, siler; başkası okuyamaz/değiştiremez
- ✅ alıcı bildirim içeriğini/alıcısını değiştiremez

### messages.rules.test.ts

**mesaj GÖNDERME** (17/17)

- ✅ anonim oturum aktif alıcıya mesaj gönderebilir
- ✅ kayıtlı hesap mesaj GÖNDEREMEZ (gerçek kimlik senderSession olamaz)
- ✅ girişsiz mesaj gönderemez
- ✅ senderSession başka bir UID olamaz (taklit)
- ✅ hız sınırı belgesi olmadan gönderilemez
- ✅ hız sınırı belgesi başka mesaja işaret ederse reddedilir
- ✅ ipucu (message_hints) olmadan gönderilemez
- ✅ tek hız artışıyla iki mesaj gönderilemez
- ✅ gövde: boş, yalnızca boşluk, 501 karakter reddedilir; 500 karakter kabul
- ✅ sahte alanlar reddedilir: gerçek kimlik, IP, favorite=true, reply, readAt, modStatus
- ✅ createdAt sahte olamaz
- ✅ alıcı aktif değilse (askıda/donmuş/yasaklı/yok) gönderilemez
- ✅ mesaj kabulünü kapatan alıcıya gönderilemez
- ✅ alıcı tarafından engellenen oturum gönderemez
- ✅ admin'in yasakladığı oturum gönderemez (active=true); kaldırılınca gönderebilir
- ✅ hazır soru kimliği (questionId) kabul edilir, uzunu reddedilir
- ✅ bakım modu ve hız sınırı dışında kendine mesaj: anonim oturumun profili yoktur (alıcı olamaz)

**HIZ SINIRI (sender_limits)** (7/7)

- ✅ bekleme süresi (20 sn) dolmadan ikinci mesaj reddedilir
- ✅ bekleme süresi dolduktan sonra sayaç +1 ile gönderilir
- ✅ sayaç +1'den fazla veya aynı kalarak yazılamaz (sıfırlama dahil)
- ✅ günlük 30 mesaj sınırı aşılamaz
- ✅ yeni günde sayaç 1'e döner
- ✅ sayaç belgesi silinerek sıfırlanamaz; başkasının sayacı yazılamaz/okunamaz
- ✅ kayıtlı hesap sayaç belgesi yazamaz

**mesaj OKUMA (gizlilik)** (6/6)

- ✅ alıcı kendi mesajını okur ve listeler
- ✅ başka kullanıcı mesajı okuyamaz / sorgulayamaz
- ✅ gönderen (kendi gönderdiğini bile) okuyamaz
- ✅ girişsiz ve başka anonim oturum okuyamaz
- ✅ askıdaki alıcı kendi mesajlarını okuyabilir (erişim hakkı)
- ✅ admin okuyabilir

**mesaj DEĞİŞTİRME / SİLME** (9/9)

- ✅ alıcı favori, arşiv, okundu ve cevap işlemlerini yapar
- ✅ alıcı gövdeyi, göndereni, alıcıyı, zamanı ve moderasyon durumunu DEĞİŞTİREMEZ
- ✅ okundu damgası sahte veya tekrar yazılamaz; cevap biçimi/uzunluğu doğrulanır
- ✅ gönderen mesajı değiştiremez/silemez
- ✅ başka kullanıcı güncelleyemez/silemez
- ✅ alıcı kendi mesajını siler
- ✅ askıdaki alıcı güncelleyemez ve silemez; donmuş alıcı silebilir
- ✅ admin moderasyonu yalnızca audit'li: 'removed' + gövde '[removed]'
- ✅ admin gövdeyi serbest metinle değiştiremez; mesajı fiziksel silemez

**GÖNDEREN İPUÇLARI (message_hints) — Premium kapısı + gizlilik** (10/10)

- ✅ gönderim sırasında yazılan ipucu yalnızca izin verilen kategorileri içerir
- ✅ IP, kesin konum, parmak izi, kullanıcı adı alanları YAZILAMAZ
- ✅ kategori dışı değerler reddedilir
- ✅ trust alanı 'verified' gibi yükseltilemez
- ✅ bölge ipucu yalnızca açık izinle ve yalnızca dil + saat dilimi (kesin konum değil)
- ✅ Premium alıcı ipuçlarını okur
- ✅ Premium OLMAYAN alıcı ipuçlarını okuyamaz (kural düzeyinde kapı)
- ✅ gönderen, başka kullanıcı ve girişsiz ipucu okuyamaz; admin okur
- ✅ ipucu sonradan değiştirilemez; gönderen silemez; alıcı silebilir
- ✅ mesajsız (yetim) ipucu oluşturulamaz

**mesaj RAPORLAMA** (8/8)

- ✅ alıcı kendi mesajını raporlar (delil kopyası doğrulanır)
- ✅ başkasının mesajını raporlayamaz
- ✅ sahte delil (bodySnapshot/senderSession) reddedilir
- ✅ doküman kimliği uyumsuzsa, status 'actioned' ise, geçersiz sebep ise reddedilir
- ✅ aynı mesaj ikinci kez raporlanıp ezilemez; raporlayan sonradan düzenleyemez/silemez
- ✅ anonim ve askıdaki kullanıcı rapor oluşturamaz
- ✅ raporu yalnızca raporlayan ve admin okur
- ✅ admin raporu audit'li günceller; audit'siz veya serbest alanla güncelleyemez

**TEPKİLER (message_reactions)** (7/7)

- ✅ alıcı kendi mesajına tepki verir
- ✅ başka kullanıcı tepki veremez
- ✅ gönderen yalnızca CEVAPLANMIŞ mesaja tepki verebilir
- ✅ alıcı tepkileri kapattıysa gönderen tepki veremez
- ✅ başka anonim oturum cevaplanmış mesaja bile tepki veremez
- ✅ kimlik/emoji/alıcı sahteciliği reddedilir
- ✅ tepki sahibi emojiyi değiştirir/siler; diğerleri okuyamaz/değiştiremez

**ENGELLEME (blocked_users)** (5/5)

- ✅ alıcı, mesajı gönderen oturumu engeller; sonra o oturum mesaj gönderemez
- ✅ mesajı göndermeyen bir oturum 'engellenmiş' olarak kaydedilemez
- ✅ başkasının mesajı üzerinden engel kaydı oluşturulamaz
- ✅ kimlik uyumsuzluğu reddedilir; engel kaydı güncellenemez
- ✅ engel kaydını yalnızca sahibi okur/siler; kaldırınca gönderebilir

**sender_bans (admin)** (1/1)

- ✅ admin oturumu audit + yeniden doğrulama ile yasaklar; kullanıcı/anonim yasaklayamaz

### premium.rules.test.ts

**premium_entitlements — kullanıcı kendi Premium'unu DEĞİŞTİREMEZ** (6/6)

- ✅ normal kullanıcı kendine entitlement oluşturamaz (hiçbir kaynakla)
- ✅ Premium kullanıcı kendi kaydını güncelleyemez/uzatamaz/silemez
- ✅ başkasına Premium veremez; anonim ve girişsiz veremez
- ✅ kullanıcı users belgesine isPremium yazarak Premium olamaz
- ✅ sahte token claim'leri (isPremium:true) yetki vermez
- ✅ sahip kendi kaydını okur; başkası okuyamaz

**premium_entitlements — admin yönetimi** (8/8)

- ✅ admin audit + yeniden doğrulama ile Premium verir
- ✅ geliştirme kaynaklı (source:'dev') ve süreli Premium verilebilir
- ✅ audit kaydı olmadan verilemez
- ✅ yeniden kimlik doğrulaması eski admin veremez
- ✅ 'billing' kaynağı (gerçek ödeme) istemciden yazılamaz — sunucu doğrulaması gerektirir
- ✅ geçmiş bitiş tarihi ve ek alanlar reddedilir
- ✅ admin Premium'u kapatır (active=false) audit'li; audit'siz kapatamaz; silemez
- ✅ kapatılan Premium kullanıcı yetkisini hemen kaybeder

**Premium geçerliliği: süre, hesap durumu, geliştirme modu** (9/9)

- ✅ süresi dolmuş Premium geçersizdir
- ✅ süresi dolmamış süreli Premium geçerlidir
- ✅ askıya alınan Premium kullanıcı Premium özelliklerini kullanamaz
- ✅ dev modu AÇIK + development ortamı: tüm aktif kullanıcılar Premium sayılır
- ✅ dev modunda bile askıdaki/yasaklı kullanıcı Premium olamaz
- ✅ dev modu KAPALI + development ortamı: Premium olmayan kullanıcı erişemez
- ✅ üretim ortamında dev bayrağı (hatalı şekilde true olsa bile) ETKİSİZDİR
- ✅ ayar belgesi yoksa Premium verilmez (güvenli varsayılan)
- ✅ kullanıcı dev bayrağını açamaz

**Premium kapılı veriler: ziyaretçi, ipucu, oyun** (4/4)

- ✅ Premium sahip kendi ziyaretlerini sorgular; Premium olmayan sorgulayamaz
- ✅ Premium kullanıcı başkasının ziyaretlerini okuyamaz
- ✅ ziyaretçi kendi ziyaret kaydını okuyamaz; admin okur
- ✅ Premium oyun yalnızca Premium kullanıcıya açılır

### users.rules.test.ts

**kayıt (users + usernames + profiles aynı batch)** (16/16)

- ✅ kayıtlı kullanıcı geçerli kayıt yapabilir
- ✅ büyük harfli kullanıcı adı: username orijinal, usernameLower küçük olmalı
- ✅ anonim oturum kayıt yapamaz
- ✅ girişsiz kayıt yapamaz
- ✅ başkasının UID'si adına kayıt yapılamaz
- ✅ status='suspended' / 'banned' / 'deleted' ile kayıt olunamaz
- ✅ rıza (consent) yoksa kayıt reddedilir
- ✅ kullanıcı adı alınmışsa kayıt reddedilir
- ✅ kullanıcı adı büyük/küçük harf farkıyla alınamaz
- ✅ rezerve ve biçimi bozuk kullanıcı adları reddedilir
- ✅ usernames belgesi başka UID'ye işaret ederse reddedilir
- ✅ usernames belgesi olmadan veya profil olmadan kayıt reddedilir
- ✅ aynı kullanıcı belgesini ikinci kez 'create' ile ezemez (update kurallarına tabi)
- ✅ zaman damgası sahte olamaz
- ✅ kayıtta isPremium/role gibi ek alanlar reddedilir
- ✅ profil: özel avatar URL'si ve premium tema reddedilir

**users okuma/yazma** (12/12)

- ✅ sahip kendi belgesini okur; başkası okuyamaz
- ✅ kullanıcı listesi yalnızca admin
- ✅ askıya alınmış kullanıcı kendi belgesini okuyabilir (erişim hakkı) ama değiştiremez
- ✅ yasaklı kullanıcı kendini aklayamaz/silemez
- ✅ sahip ayar, dil, lastActiveAt günceller
- ✅ sahip active <-> frozen geçişi yapabilir; 'suspended'/'banned'/'deleted' yapamaz
- ✅ donmuş hesap sahibi kendini etkinleştirebilir
- ✅ sahip admin alanlarını (statusReason, auditId, isPremium, role) ekleyemez
- ✅ createdAt ve consent değiştirilemez
- ✅ lastActiveAt sahte zamanla yazılamaz; ayar şeması bozulamaz
- ✅ başkasının belgesini değiştiremez / silemez
- ✅ sahip kendi hesabını (belgesini) silebilir

**kullanıcı adı değiştirme** (8/8)

- ✅ ilk değişim (usernameChangedAt=null) serbest
- ✅ 7 gün dolmadan ikinci değişim reddedilir
- ✅ 7 günden sonra değişim serbest
- ✅ alınmış ada değişim reddedilir
- ✅ yeni adı usernames'e yazmadan değişim reddedilir
- ✅ eski ad bırakılırsa (kullanıcı artık kullanmıyorsa silinebilir; kullanıyorsa silinemez)
- ✅ rezerve adlara değişim reddedilir
- ✅ askıdaki kullanıcı ad değiştiremez

**usernames** (3/3)

- ✅ giriş yapmış (anonim dahil) tek belge okuyabilir; girişsiz okuyamaz; liste yok
- ✅ başkasının kullanıcı adı silinemez / güncellenemez / devralınamaz
- ✅ kayıtsız hesaba usernames belgesi açılamaz (kullanıcı belgesi olmadan)

**profiles** (11/11)

- ✅ aktif hesabın profili herkese (girişli) açık; girişsiz kapalı
- ✅ donmuş/askıdaki/yasaklı hesabın profili gizlenir (sahibi ve admin görebilir)
- ✅ profil listesi yalnızca admin
- ✅ sahip profilini günceller; başkası güncelleyemez/silemez
- ✅ gizlilik ayarları sahibi tarafından değişir
- ✅ geçersiz avatar / uzun bio / boş ad / ek alan reddedilir
- ✅ Premium olmayan kullanıcı premium tema seçemez; Premium kullanıcı seçer
- ✅ geliştirme modunda (development + bayrak) herkes premium tema seçebilir; üretimde bayrak etkisiz
- ✅ askıdaki kullanıcı profilini güncelleyemez
- ✅ admin profili audit'li moderasyonla düzeltir; audit'siz reddedilir
- ✅ kullanıcı kendi profilini silebilir
