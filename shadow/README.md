# SHADOW — YOUR SECRETS. YOUR WORLD.

Anonim mesajlaşma ve sosyal etkileşim platformu. Bu klasör, depodaki **NEXUS** projesinden tamamen bağımsızdır;
NEXUS dosyalarına ve iş akışına dokunulmaz.

| Klasör | İçerik |
|---|---|
| `android/` | Kotlin + Jetpack Compose + Material 3 + Hilt, paket adı `com.shadow.app` |
| `web/` | React + TypeScript + Vite. İki ayrı çıktı: kullanıcı uygulaması ve Super Admin |
| `firebase/` | Firestore kuralları, indeksler, Hosting yapılandırması, kural testleri (Emulator) |
| `docs/` | Mimari, kurulum, güvenlik, aşama planı |

## Durum: AŞAMA 11 (NGL tarzı arayüz + telemetri + genişletilmiş admin)

Aşama 11: web ve Android arayüzü yeniden tasarlandı (OYNA | GELEN KUTUSU sekmeleri, soru kartı, adım 1/2 paylaşım, zarf kartlı gelen kutusu, `/u/:kullanici` herkese açık sayfa, masaüstünde telefon çerçevesi).
Yönetici için IP/ülke/şehir/ISP/cihaz/tarayıcı/ekran/işlem telemetrisi (**istemci beyanı**, yalnızca admin okur), IP engeli, kayıt kapatma, duyuru/bakım şeridi, log temizleme. Sınırlar: [SECURITY.md bölüm M](docs/SECURITY.md). Test sonuçları: [TEST_REPORT_STAGE11](docs/TEST_REPORT_STAGE11.md).

### Aşama 10 (güvenlik, test ve yayın hazırlığı)

Aşama 10: tüm aşamalar bütüncül gözden geçirildi; **TTL ilkeleri** indeks dosyasına eklendi, her iki Hosting hedefine **Content-Security-Policy** konuldu (E2E gerçek CSP altında ihlal denetler),
Android'de boş taban adres koruması, **`scripts/preflight.mjs`** yayın öncesi denetimi (CI'da çalışır), sorgu↔indeks denetimi, [SECURITY.md](docs/SECURITY.md) bölüm L (özet/sınırlar/kapsam dışı)
ve [SETUP.md](docs/SETUP.md) "Canlı yayın rehberi (`shadow-dfb6f`)". Test sonuçları ve **çalıştırılmayanlar**: [TEST_REPORT_STAGE10](docs/TEST_REPORT_STAGE10.md).

### Aşama 9 (Android tamamlama)

Aşama 9: Android uygulaması web ile tutarlı hâle getirildi: "SHADOW bağlantısı aç" ile **güvenli web geçişi** (misafir mesaj/yanıt yalnızca web'de; uygulamada anonim oturum yok;
yalnızca kendi sitemizin bağlantıları, adres temelden yeniden kurulur), profil/oyun bağlantısı paylaşma ve tarayıcıda önizleme, **uygulama içi bildirimler** (admin panelinden "Bildirim gönder"),
"Kim baktı?" görünürlük ayarı, oyun/ziyaret ekranlarında yükleniyor/hata/yeniden dene/bulunamadı durumları ve **gizlilik sözleşme testleri** (admin kodu yok, yalnızca INTERNET izni, IP/konum/parmak izi yok).
Firestore kuralları değişmedi (287 test). Test sonuçları: [TEST_REPORT_STAGE9](docs/TEST_REPORT_STAGE9.md). Önceki: Aşama 8 Super Admin ([rapor](docs/TEST_REPORT_STAGE8.md)). Önceki: Aşama 7 Oyun Merkezi ([rapor](docs/TEST_REPORT_STAGE7.md)), Aşama 6 Premium katmanı ([rapor](docs/TEST_REPORT_STAGE6.md)).

### Aşama 5 (ziyaretçi analitiği — "Kim baktı?")

Aşama 5: herkese açık profil (`/{kullanıcıadı}`) açılınca, sahibi izin verdiyse (`trackVisits`) ve hesap aktifse **kaba kategorilerle**
(cihaz/işletim sistemi/tarayıcı/ekran sınıfı/kaynak + gün) bir ziyaret kaydı yazılır; hepsi **istemci beyanıdır (`client_reported`)**
ve arayüzde "doğrulanmamış" diye etiketlenir. IP, konum, parmak izi, tam user-agent, ziyaretçi kimliği toplanmaz/gösterilmez.
Sahibi **web ve Android'de** "Kim baktı?" ekranında toplam / bugün / 7 / 30 gün ve dağılımları görür; bu ekran Premium kapısının
arkasındadır (kural düzeyinde; kullanıcı kendini yükseltemez). Firestore kuralları **değişmedi** (271 test aynen geçer).
Test sonuçları: [TEST_REPORT_STAGE5](docs/TEST_REPORT_STAGE5.md). Android ziyaret **yazmaz**, yalnızca görüntüler.

### Aşama 4 (anonim mesajlaşma ve gelen kutusu)

Aşama 4: ziyaretçi, kayıt olmadan ve uygulama indirmeden web bağlantısından anonim mesaj gönderir (zar/hazır soru, emoji, sayaç,
hız sınırı, istemci küfür/spam denetimi, dönüşüm ekranı). Alıcı **web ve Android'de** gerçek zamanlı gelen kutusunda okur, yanıtlar,
favori/arşiv/sil/engelle/raporla yapar, yanıtı dikey 1080×1920 PNG hikâye kartı olarak paylaşır. Gönderen oturum kimliği arayüze
ulaşmaz. Firestore kuralları **değişmedi** (271 test aynen geçer). Test sonuçları: [TEST_REPORT_STAGE4](docs/TEST_REPORT_STAGE4.md).
Android'de mesaj **gönderme** yoktur (bilinçli: gönderme web bağlantısı üzerindendir).

### Aşama 3 (kullanıcı / hesap sistemi)

Aşama 3: e-posta ile kayıt, giriş, şifre sıfırlama, e-posta doğrulama, profil (avatar, tema, gizlilik), benzersiz
kullanıcı adı ve güvenli değişimi, hesap dondurma ve silme — **web ve Android aynı Firebase hesabını** kullanır.
Anonim gönderici oturumu kayıtlı hesaptan ayrıdır. Test sonuçları: [TEST_REPORT_STAGE3](docs/TEST_REPORT_STAGE3.md).
Firestore kuralları Aşama 3'te **değiştirilmedi** (Aşama 2'nin 271 testi aynen geçer).

### Aşama 2 (veri modeli ve güvenlik kuralları)

Aşama 2: 21 koleksiyonluk Firestore modeli, `firestore.rules`, indeksler, 271 Emulator testi, mutasyon testi
([DATA_MODEL](docs/DATA_MODEL.md), [SECURITY](docs/SECURITY.md), [TEST_REPORT](docs/TEST_REPORT.md), [MUTATION_TESTS](docs/MUTATION_TESTS.md)).

Aşama 1: derlenen Android/Web iskeletleri, tasarım belirteçleri, TR/EN dil altyapısı, Firebase yapılandırma katmanı
(yapılandırma yoksa açıkça "yapılandırılmadı" der), her şeyi reddeden Firestore kuralı ve emulator testleri.

**Henüz YOK:** anonim mesaj gönderme/gelen kutusu, Premium işlevleri, oyunlar, admin işlevleri. Admin ekranı bu aşamada yalnızca kilit ekranıdır.
Canlı Firebase bağlantısı yoktur; Firebase hesabı oluşturulunca [docs/SETUP.md](docs/SETUP.md) izlenir.

## Komutlar

```
cd web && npm ci && npm run typecheck && npm test && npm run build
cd firebase && npm ci && npm run test:rules        # Java gerekir (Firestore Emulator)
cd firebase && npm run test:integration            # Aşama 3: Auth+Firestore emülatörü, gerçek kurallar
node scripts/preflight.mjs [--ci]                  # Aşama 10: yayın öncesi statik denetim
cd firebase && npm run test:e2e                    # Aşama 3: gerçek tarayıcı (Playwright gerekir), emülatörlere karşı
cd android && ./gradlew assembleDebug testDebugUnitTest
```
