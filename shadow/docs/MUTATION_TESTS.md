# Kural mutasyon testi

Üretim: `scripts/mutation-test.py` · 2026-12-07 · 18 mutasyon, 16 yakalandı.

Her satırda bir güvenlik kuralı bilerek zayıflatılır ve tüm test paketi çalıştırılır. **YAKALANDI** = en az bir test kırıldı (testler o kuralı gerçekten koruyor). **KURTULDU** = hiçbir test kırılmadı; ya test boşluğu ya da bilinçli katmanlı savunmadır (aşağıda açıklanır).

| Mutasyon | Sonuç | Test çıktısı |
|---|---|---|
| Admin yetkisi allowlist yerine token claim'inden gelir | YAKALANDI | Tests  40 failed | 231 passed (271) |
| Audit log zorunluluğu kaldırılır (auditOk her zaman true) | YAKALANDI | Tests  16 failed | 255 passed (271) |
| Eski audit kaydı yeniden kullanılabilir (!exists kaldırılır) | YAKALANDI | Tests  2 failed | 269 passed (271) |
| Yeniden kimlik doğrulama kontrolü kaldırılır | YAKALANDI | Tests  3 failed | 268 passed (271) |
| Kayıtlı hesap mesaj oluşturabilir (isAnon -> signedIn, yalnızca messages kuralında) | KURTULDU | Tests  271 passed (271) |
| Her giriş yapmış kullanıcı her mesajı okuyabilir | YAKALANDI | Tests  4 failed | 267 passed (271) |
| Gönderen ipuçlarında Premium kapısı kaldırılır | YAKALANDI | Tests  9 failed | 262 passed (271) |
| Dev Premium bayrağı ortamdan (environment) bağımsız çalışır | YAKALANDI | Tests  2 failed | 269 passed (271) |
| Premium tema kontrolü kaldırılır | YAKALANDI | Tests  4 failed | 267 passed (271) |
| Hız sınırı sayaç artışı kontrolü kaldırılır | YAKALANDI | Tests  2 failed | 269 passed (271) |
| Alıcı mesaj gövdesini değiştirebilir | YAKALANDI | Tests  1 failed | 270 passed (271) |
| Kullanıcı kendi status'unu serbestçe değiştirebilir | YAKALANDI | Tests  2 failed | 269 passed (271) |
| Varsayılan reddet kuralı 'izin ver' olur | YAKALANDI | Tests  230 failed | 41 passed (271) |
| Premium entitlement'ı admin olmayan yazabilir (yalnızca dış kapı) | KURTULDU | Tests  271 passed (271) |
| Engellenen gönderen kontrolü kaldırılır | YAKALANDI | Tests  2 failed | 269 passed (271) |
| Rapor delil (bodySnapshot) doğrulaması kaldırılır | YAKALANDI | Tests  1 failed | 270 passed (271) |
| Ziyaret kaydı saklama süresi (TTL) zorunluluğu kaldırılır | YAKALANDI | Tests  1 failed | 270 passed (271) |
| Profil sahibi ziyaret kaydını kapatsa da kayıt yazılır (trackVisits) | YAKALANDI | Tests  1 failed | 270 passed (271) |

## Kurtulan mutasyonlar (açıklama)

- **Kayıtlı hesap mesaj oluşturabilir (isAnon -> signedIn, yalnızca messages kuralında)** — Eşdeğer mutant (katmanlı savunma): mesaj aynı batch'te `message_hints` ve `sender_limits` yazılmasını da gerektirir; ikisi de `isAnon()` ister. Kayıtlı hesap bu iki belgeyi yazamadığı için mesajı da oluşturamaz. Test (`kayıtlı hesap mesaj GÖNDEREMEZ`) bu bütünsel davranışı doğrular.
- **Premium entitlement'ı admin olmayan yazabilir (yalnızca dış kapı)** — Eşdeğer mutant (katmanlı savunma): `validEntitlementCreate` içindeki `adminCritical()` da `isAdmin()` ister; dış kapı gevşese de iç kapı reddeder.
