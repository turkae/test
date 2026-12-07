# Firestore veri modeli ve erişim izinleri (Aşama 2)

Kaynak gerçek: `firebase/firestore.rules`. Bu belge kuralların **uyguladığı** şeyi anlatır; tüm satırlar
`firebase/tests/*.test.ts` altında Emulator ile test edilmiştir ([TEST_REPORT.md](TEST_REPORT.md)).

## Genel kurallar

- **Varsayılan reddet.** Tanımsız yollar ve tanımsız işlemler reddedilir.
- **Kimlik türleri:** *kayıtlı* (e-posta/şifre), *anonim* (Firebase Anonymous Auth: ziyaretçi/anonim gönderen), *admin* (aşağıda).
- **Admin = `admin_allowlist/{uid}` belgesi VARDIR.** Bu koleksiyona istemci yazamaz; belge Firebase Console'dan elle eklenir.
  Token claim'leri (`admin`, `role`, `isPremium`...) hiçbir kuralda kullanılmaz; sahte claim testleri vardır.
- **Premium = geçerli `premium_entitlements/{uid}` VEYA geliştirme modu** ve hesap `active`. Kullanıcı hiçbir şekilde yazamaz.
- **Hesap durumu (`users.status`):** `active`, `frozen` (kullanıcı kendisi dondurur), `suspended`, `banned`, `deleted` (yalnızca admin).
  Yalnızca `active` hesap: profili görünür, mesaj alır, yazma yapar. `frozen` hesap silebilir/geri dönebilir; `suspended/banned` hesap
  yalnızca **okuyabilir** (erişim hakkı) ve kendini aklayamaz/silemez.
- **Audit zorunluluğu:** admin yazmaları isteğin `auditId` alanındaki `admin_audit_logs` kaydıyla **aynı batch/transaction** içinde olmak
  zorundadır (kayıt önceden yok, yazmadan sonra var, sahibi bu admin, `targetPath` bu belgenin yolu). Eski kayıt yeniden kullanılamaz.
  `adminCritical` işlemler ayrıca son 5 dakikada yeniden kimlik doğrulama (`auth_time`) ister.
- **Güvenilirlik sınıfları** (`trust` alanı):
  | Değer | Anlamı |
  |---|---|
  | `client_reported` | İstemci beyanı. Sunucu doğrulaması **yok**; değiştirilmiş istemci yanlış yazabilir. Kural yalnızca biçim/kategori/zaman doğrular. |
  | `client_derived` | İstemcide (admin veya Premium sahip) hesaplanmış toplulaştırma. Doğrulanmamıştır. |
  | *(alan yok)* | Kuralların kendisinin zorladığı yapısal veri (ör. `createdAt == request.time`). |
  | `server_verified` | **Bu aşamada hiçbir kayıt bu değeri alamaz** (sunucu yok). Kurallar bu değeri reddeder. |

## İşlem kısaltmaları
`G`=get, `L`=list, `C`=create, `U`=update, `D`=delete · ✅ izinli · ⛔ yasak · (k) koşullu, koşul açıklamada.

---

## Kimlik ve profil

### `users/{uid}` — hesap çekirdeği (özel)
| Alan | Tür | Açıklama |
|---|---|---|
| `username` / `usernameLower` | string | Görünen ad ve küçük harfli anahtar. `^[a-z0-9_]{3,20}$`, rezerve adlar yasak |
| `createdAt`, `lastActiveAt` | timestamp | Sunucu zamanı (`request.time`) |
| `status` | string | active / frozen / suspended / banned / deleted |
| `statusReason`, `auditId` | string | Yalnızca admin yazar |
| `locale` | `tr`\|`en` | |
| `settings` | map | `notifyMessages`, `notifyGames`, `notifySystem`, `showAsVisitor` (bool) |
| `consent` | map | KVKK: `privacyVersion`, `at` (kayıtta alınan açık rıza) |
| `usernameChangedAt` | timestamp\|null | Ad değişimi en çok 7 günde bir |

| İşlem | Kim | Koşul |
|---|---|---|
| G | sahip, admin | |
| L | admin | |
| C | kayıtlı sahip | `status='active'`; aynı batch'te `usernames` + `profiles`; rıza zorunlu |
| U | sahip (k) | yalnızca `active/frozen`; alanlar: lastActiveAt, locale, settings, status (`active↔frozen`), ad değişimi |
| U | admin (k) | yalnızca `status/statusReason/auditId`; `active/suspended/banned/deleted`; **audit + yeniden kimlik doğrulama** |
| D | sahip (k) | yalnızca `active/frozen` (askıdaki/yasaklı silerek kaçamaz). Admin silemez: `status='deleted'` kullanılır |

### `usernames/{usernameLower}` — benzersizlik rezervasyonu
`uid`, `createdAt`. **G:** giriş yapmış herkes (anonim dahil) tek belge; **L: yasak** (kullanıcı adı taraması yok).
**C:** kayıtlı sahip, aynı batch'te `users.usernameLower` eşleşir. **U:** yasak. **D:** sahip, yalnızca kullanıcı belgesi artık bu adı kullanmıyorsa.

### `profiles/{uid}` — herkese açık profil
`displayName`(1–40), `bio`(≤160), `avatarId` (`^a[0-9]{2}$`, yalnızca hazır avatar), `themeId` (`t_*` ücretsiz, `p_*` Premium),
`privacy{acceptingMessages, trackVisits, allowReactions}`, `createdAt`, `updatedAt`.
**G:** sahip/admin her zaman; diğerleri yalnızca hesap `active` ise. **L:** admin. **C:** kayıtlı sahip (yalnızca `t_` tema).
**U:** sahip (`active`; `p_` tema yalnızca Premium), admin (displayName/bio/avatarId, audit'li). **D:** sahip.

---

## Anonim mesajlaşma

### `messages/{id}`
| Alan | Açıklama |
|---|---|
| `recipientUid` | Alıcı |
| `senderSession` | Gönderenin **anonim Firebase oturumu UID'si** (gerçek hesap DEĞİL; kayıtlı hesap mesaj gönderemez) |
| `body` | 1–500 karakter (boşluk-yalnız yasak) |
| `questionId?` | Hazır soru kimliği (≤40) |
| `createdAt` | `request.time` |
| `favorite`, `archived`, `readAt?`, `reply?{text,at}` | Yalnızca alıcı değiştirir |
| `modStatus` | `ok`/`flagged`/`removed` (yalnızca admin değiştirir) |

| İşlem | Kim | Koşul |
|---|---|---|
| G/L | alıcı, admin | gönderen **okuyamaz** |
| C | anonim oturum | aktif alıcı + `acceptingMessages` + engelli/yasaklı değil + **aynı batch'te** `sender_limits` (bu mesaja işaret eder) ve `message_hints` |
| U | alıcı (k) | yalnızca `favorite/archived/readAt/reply`; hesap `active` |
| U | admin (k) | yalnızca `modStatus` (+ gövdeyi `'[removed]'` yapma); audit'li |
| D | alıcı (k) | hesap `active/frozen`. Admin fiziksel silemez |

### `message_hints/{messageId}` — gönderen ipuçları (**Premium kapısı**)
`recipientUid`, `senderSession`, `deviceCat`, `osCat`, `browserCat`, `screenCat`, `source`, `sentAt`, `trust='client_reported'`,
isteğe bağlı (yalnızca açık izinle): `regionConsent=true`, `lang`, `tzOffsetMin`.
**G/L:** admin veya **Premium alıcı** (kural düzeyinde kapı). **C:** anonim gönderen, aynı batch'te mesajla. **U:** yasak. **D:** alıcı.
IP, kesin konum, user-agent, parmak izi alanı **yazılamaz** (alan beyaz listesi).

### `sender_limits/{anonUid}` — hız sınırı
`lastSentAt`, `lastMessageId`, `dayKey`, `dayCount`. Kurallar: 20 sn bekleme, günde ≤30, sayaç yalnızca +1, silerek sıfırlama yok, tek artışla tek mesaj.
**G:** sahip anonim oturum, admin. **C/U:** yalnızca sahip anonim oturum. **D:** yasak.

### `sender_bans/{anonUid}` — admin'in oturum yasağı
`active`, `reason`, `updatedAt`, `auditId`. **G/L:** admin. **C/U:** admin (audit + yeniden doğrulama). **D:** yasak.

### `blocked_users/{ownerUid}_{blockedSession}`
`ownerUid`, `blockedSession`, `messageId`, `createdAt`. **C:** alıcı; kayıt, **o alıcıya gerçekten mesaj göndermiş** oturum için olmalı (mesajdan doğrulanır).
**G/L/D:** sahip (G/L admin de). **U:** yasak.

### `message_reports/{reporterUid}_{messageId}`
`reporterUid`, `messageId`, `reason`, `note`(≤300), `bodySnapshot`, `senderSession` (delil kopyası — mesajdan **doğrulanır**), `status`, `createdAt`; admin: `resolution`, `auditId`.
**C:** kayıtlı aktif alıcı, yalnızca kendi mesajı, mesaj başına tek rapor. **G/L:** raporlayan, admin. **U:** admin (status/resolution, audit'li). **D:** yasak.

### `message_reactions/{messageId}_{reactorUid}`
`messageId`, `reactorUid`, `recipientUid`, `emojiId` (`heart|laugh|wow|sad|fire|like`), `createdAt`.
**C:** alıcı (kendi mesajına) veya mesajın anonim göndereni (yalnızca **cevaplanmış** mesaja ve alıcı `allowReactions` açıksa). **G/L:** tepki sahibi, alıcı, admin. **U:** sahip (yalnızca emoji). **D:** sahip.

---

## Ziyaretçi ve analitik (tümü **istemci beyanı**)

### `visits/{visitorSession}_{profileUid}_{yyyymmdd}`
`profileUid`, `visitorSession`, `visitorUid?`, `dayKey`, `firstAt`, `lastAt`, `count` (≤50), `durationSec?`,
`deviceCat`, `osCat`, `browserCat`, `screenCat`, `source`, `trust='client_reported'`, `expireAt` (~180 gün, TTL).
- **IP/konum/parmak izi/user-agent alanı yoktur ve yazılamaz.**
- `visitorUid` ("Kim baktı?") yalnızca kayıtlı ve `settings.showAsVisitor=true` olan kullanıcı için, yalnızca kendi UID'si.
- Profil sahibi `trackVisits=false` yaparsa veya hesap aktif değilse kayıt yazılamaz.
- **G/L:** admin; **Premium** profil sahibi (yalnızca kendi profili). **C:** her oturum (kendi profili hariç). **U:** ziyaretçi (sayaç +1 ve ≥30 sn; süre artarak). **D:** profil sahibi.
- Sınır: sahte oturumlarla ziyaret şişirilebilir (bkz. SECURITY.md).
- **Aşama 5 kullanımı:** web profil sayfası kaydı yazar (`visitorSession` = anonim oturum, `visitorUid` yazılmaz); sahibi (Premium) `where profileUid == uid` sorgusuyla okur. `analytics_daily` bu aşamada kullanılmadı.

### `analytics_daily/{scope}_{yyyymmdd}`
`scope` (`global` veya profil UID), `dayKey`, `visits`, `uniqueVisitors`, `messages`, `registrations`, `computedAt`, `computedBy`, `trust='client_derived'`.
**G/L:** admin; kendi kapsamı için sahip. **C/U:** admin (yalnızca `global`), Premium sahip (yalnızca kendi kapsamı). **D:** yasak.
Sayaçlar **doğrulanmamış önbelleklerdir**; gerçek sayılar için admin `count()` toplulaştırma sorgularını kullanır (Aşama 5/8).

### `user_activity/{id}`
`uid`, `type` (register/login/logout/profile_update/username_change/message_sent/message_delete/message_report/account_freeze/account_delete), `resource?`, `result`, `ts`, `trust`, `expireAt` (~365 gün).
**C:** her oturum yalnızca kendi UID'si için. **G/L:** sahip, admin. **U:** yasak. **D:** sahip (KVKK silme hakkı).

### `security_events/{id}`
`type`, `severity`, `actorUid`, `resource?`, `result`, `ts`, `reviewed`, `trust`, `expireAt` (~180 gün); admin: `reviewNote`, `auditId`.
**C:** her oturum yalnızca kendi adına. **G/L:** yalnızca admin. **U:** admin (inceleme, audit'li). **D:** yasak. **Bu kayıtlar delil değil, sinyaldir** (istemci beyanı).

---

## Premium

### `premium_entitlements/{uid}`
`active`, `source` (`dev`|`admin`; `billing` **rezerve**, istemciden yazılamaz), `plan='premium'`, `grantedAt`, `expiresAt|null`, `updatedAt`, `auditId`.
**G:** sahip, admin. **L:** admin. **C/U:** yalnızca admin — audit + yeniden kimlik doğrulama. **D:** yasak (kapatmak için `active=false`).

### Geliştirme modu (`admin_settings/public`)
İki mekanizma, ikisi de **yalnızca admin** tarafından yönetilir:
1. **Hesap bazlı:** admin test hesabına `source:'dev'` entitlement verir (audit'li).
2. **Platform geneli:** `admin_settings/public.premiumDevMode=true` — yalnızca `environment=='development'` iken **etkilidir** ve yalnızca bu durumda açılabilir.
   `environment` alanı Console'dan belirlenir ve **istemciden değiştirilemez**; üretim projesinde (`environment:'production'`) bayrak yazılamaz ve yanlışlıkla `true` olsa bile etkisizdir.
Kullanıcı tarafından yazılabilen hiçbir alan Premium vermez.

### Aşama 6: istemci Premium durumu
`isPremium` mantığı web (`shared/premium/premium.ts`) ve Android (`PremiumPolicy`) tarafında aynen yansıtılır: `userActive && (entitlement aktif ve süresi dolmamış || (premiumDevMode && environment==development))`. `Account.premiumSource`: `entitlement | dev_mode | none`.

### Premium'a bağlı kapılar (kural düzeyinde)
`message_hints` okuma (gönderen ipuçları), `visits` okuma (Kim baktı? / ziyaretçi istatistikleri), `analytics_daily` profil kapsamı,
Premium oyun/soru paketi okuma ve oturum açma, `p_*` temalar. Sınırsız erişim, reklamsız kullanım vb. UI/ürün katmanıdır; kural zorlamaz.

---

## Oyunlar

### `games/{slug}`
`slug`, `kind` (`game`|`pack`), `titleTr`, `titleEn`, `tier` (`free`|`premium`), `enabled`, `order`, `questions` (≤50), `updatedAt`, `auditId`.
**G/L:** admin; diğerleri yalnızca `enabled` ve (`free` veya Premium). **İstemci sorgusu `where('enabled','==',true)` ve `where('tier','==',…)` içermelidir.**
**C/U:** admin (audit'li). **D:** yasak (`enabled=false`).

### `game_catalog/{slug}` (Aşama 7 — herkese açık vitrin)
`slug, kind, titleTr, titleEn, descTr(≤200), descEn, tier, enabled, order, updatedAt, auditId`. **`questions` YOKTUR.** **G/L:** admin veya giriş yapmış kullanıcı (`enabled==true`; sorgu `where('enabled','==',true)` içermeli). **C/U:** admin (audit'li). **D:** yasak.
Örnek veri: `firebase/seed/games.premium.json` (`games` + `game_catalog`: `vip_deep`, `vip_fun`).

### `game_sessions/{id}` ve `game_sessions/{id}/answers/{guestUid}`
Oturum: `ownerUid`, `gameId`, `status` (`open`→`closed`), `createdAt`, isteğe bağlı `prompt` (1–200). `gameId` yerleşik 5 ücretsiz moddan biri VEYA etkin `games` belgesi (Premium kademe için Premium). **C:** kayıtlı aktif sahip; Premium oyun için Premium. **G:** giriş yapmış herkes (açık oturum; id tahmin edilemez) / kapalı için sahip. **L:** sahip (sorguda `ownerUid`), admin. **U:** sahip (yalnızca kapatma). **D:** sahip.
Cevap: `guestUid`, `text`(≤300), `createdAt`, isteğe bağlı `choice` (`truth|dare|red|green`). **C:** açık oturuma, kendi UID'siyle, sahip değil. **G/L:** konuk (kendi), oturum sahibi, admin. **U:** yasak. **D:** konuk, oturum sahibi.

### `notifications/{id}`
`uid`, `type` (`system|moderation|premium`), `title`, `body`, `read`, `createdAt`, `auditId`. **C:** yalnızca admin (audit'li); kullanıcılar **sahte bildirim oluşturamaz**. **G/L:** sahip, admin. **U:** sahip (yalnızca `read`). **D:** sahip.
Yeni mesaj bildirimi istemcide gelen kutusu dinleyicisinden türetilir (sunucu olmadan başkası adına bildirim yazmak güvenli olmaz).

---

## Yönetim (kullanıcı verisinden ayrı)

### `admin_allowlist/{uid}`
Alan serbest (ör. `addedAt`). **G:** kişi yalnızca **kendi** kaydını. **L/C/U/D:** yasak (yalnızca Console).

### `admin_settings/{doc}`
`public` belgesi: `environment`, `premiumDevMode`, `maintenance`, `announcement?`, `updatedAt`, `auditId`. **G:** `public` için her giriş yapmış oturum; diğerleri admin. **C/D:** yasak (Console). **U:** admin — audit + yeniden doğrulama.

### `admin_audit_logs/{id}`
`adminUid`, `action` (sabit liste; Aşama 8: `+message_view, user_view` okuma kayıtları), `targetPath`, `summary?`, `result`, `at`, `details?` (≤20 anahtar). **G/L/C:** admin. **U/D:** yasak (append-only).

---

## Telemetri ve IP engeli (Aşama 11 — İSTEMCİ BEYANI, yalnızca admin okur)

### `client_sessions/{sid}`
Oturum başına bir belge (sid 16–40 karakter, istemci üretir). `uid` (= auth uid), `role` (`visitor`|`user`), `ip`, `country`, `city`, `isp` (üçüncü taraf IP servisi, tarayıcıdan), `deviceType`, `os`, `browser`, `screen`, `path`, `actions`, `firstSeen`, `lastSeen`, `trust='client_reported'`, `expireAt` (~90 gün TTL).
Sahibi yalnızca `path/actions/lastSeen/role` günceller (tek güncellemede sayaç +50'den fazla artamaz). **Okuma/liste/silme: yalnızca admin** (silme için yeni kimlik doğrulama).

### `client_events/{id}`
`sessionId`, `uid`, `type` (`page_view|register|login|message_sent|link_copy|share`), `path`, `ts`, `expireAt`. Yalnızca oluşturulur (güncelleme yok). Okuma/silme yalnızca admin.

### `message_telemetry/{messageId}`
Anonim mesajla **aynı batch'te** yazılır (kurallar: mesajın `senderSession`'ı = isteği yapan anonim hesap). `ip`, `ipKey` (SHA-256), `country`, `city`, `isp`, `deviceType`, `os`, `browser`, `screen`, `sentAt`, `expireAt`. **Alıcı bunu okuyamaz**; yalnızca admin. Engelli bir `ipKey` ile batch reddedilir (istemci beyanlı — SECURITY M).

### `ip_bans/{sha256(ip)}`
Belge kimliği IP'nin SHA-256'sıdır. Alanlar: `ip`, `reason`, `bannedAt`, `adminUid`, `auditId`. Oluşturma: admin + yeni kimlik doğrulama + audit. Tek belge herkesçe sorgulanabilir (istemci kendi IP anahtarını kontrol eder), liste yalnızca admin.

### Ek alanlar
`profiles.prompt` (isteğe bağlı, ≤80): NGL tarzı soru kartı metni. `admin_settings/public.registrationsOpen` (bool): `false` iken kurallar yeni hesap oluşturmayı reddeder.

## Gerekli indeksler
`firestore.indexes.json` (22 bileşik indeks): mesaj kutusu (alıcı + arşiv/favori + zaman), raporlar, ziyaretler, aktiviteler, güvenlik olayları,
bildirimler, oyunlar (`enabled`+`tier`+`order`), oturumlar, audit logları, kullanıcı listesi. **Canlı projeye dağıtılmadı** (Firebase hesabı yok);
doğrulama `firebase deploy --only firestore:indexes` sırasında yapılır.
