# Aşama planı

| # | İçerik | Durum |
|---|---|---|
| 0 | Mimari rapor | Onaylandı |
| 1 | İskelet: Android, Web, Firebase, Docs, CI | Tamamlandı, onaylandı |
| 2 | Firestore veri modeli + Rules + Emulator testleri | Tamamlandı, onaylandı |
| 3 | Kimlik ve profil (kayıt, giriş, kullanıcı adı, avatar, hesap işlemleri) — web + Android | Tamamlandı, onaylandı |
| 4 | Anonim mesajlaşma, gelen kutusu, engelleme, raporlama, limitler, filtre — web gönderme + web/Android gelen kutusu | Tamamlandı, onaylandı |
| 5 | Ziyaretçi analitiği ("Kim baktı?"): ziyaret kaydı, istatistikler, Premium kilidi — web + Android görüntüleme | Tamamlandı, onaylandı |
| 6 | Premium yetki katmanı + geliştirme modu; Premium modüller (ipuçları, temalar, filtreler, Premium ekranı, oyun kilit altyapısı) — web + Android | Tamamlandı, onaylandı |
| 7 | Oyun Merkezi: vitrin + kilit, 5 yerleşik mod, Premium paketler, hikâye kartı — web + Android (sahip tarafı) | Tamamlandı, onaylandı |
| 8 | Super Admin paneli (12 modül): mesaj/şikâyet moderasyonu, kullanıcı + Premium yönetimi, oyun/ayar yönetimi, audit — yalnızca web | Tamamlandı, onaylandı |
| 9 | Android tamamlama: güvenli web geçişi (misafir akışı), uygulama içi bildirimler, ayar/durum tutarlılığı, gizlilik sözleşme testleri | Tamamlandı, onaylandı |
| 10 | Güvenlik gözden geçirme, test/CI doğrulama, yayın hazırlığı: TTL, CSP, preflight, indeks denetimi, canlı yayın rehberi (`shadow-dfb6f`) | Tamamlandı |
| 11 | Canlı sonrası yeniden tasarım: NGL tarzı web+Android arayüzü, soru kartı, `/u/:kullanici`, telemetri (IP/cihaz/oturum), IP engeli, genişletilmiş admin (IP & Cihaz İzleme, kayıt kapatma, log temizleme) | **Tamamlandı, onay bekliyor** |
| 12 | Spark uyumu (TTL/`expireAt` kaldırıldı), hızlı başlangıç, NGL akışları, canlı mesaj akışı, kullanıcı/oturum zaman çizelgesi, admin otomatik Premium, siber HUD, Android WebView kabuğu | **Tamamlandı, onay bekliyor** |
| 13 | NGL eşitleme: kayıtta canlı kullanıcı adı/e-posta kontrolü (`email_index`), kompakt avatar seçici, kart temaları (tüm arayüz tonu), NGL gelen kutusu satırları, Seçenekler sayfası + gruplu Ayarlar (gizli kelime, engel listesi, bağlantıyı duraklat, filtre), yalnızca admin hesabına Komuta Merkezi girişi, Android'de admin sitesi uygulama içinde | **Tamamlandı, onay bekliyor** |

Her aşama onayınız olmadan başlamaz. Admin kapsamı: dashboard, kullanıcı, mesaj, ziyaretçi, aktivite, anonim mesaj
istatistikleri, Premium, oyun, rapor/şikâyet, güvenlik olayları, sistem ayarları, admin işlem geçmişi.
