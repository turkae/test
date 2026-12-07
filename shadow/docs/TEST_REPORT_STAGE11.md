# Aşama 11 test raporu

## Çalıştırılan (yerelde, gerçek sonuçlar)
| Paket | Sonuç |
|---|---|
| Firestore kuralları | 303 test (287 eski + 16 yeni: client_sessions, client_events, message_telemetry, ip_bans, kayıt kapatma, soru kartı metni) |
| Web birim + `tsc` | 101 (+6 telemetri birim testi) |
| Entegrasyon (Auth+Firestore emülatörü) | 124 (+5: telemetri, IP engeli, kayıt kapatma, log temizleme) |
| E2E (Playwright, yerel) | 36/36 (yeni: IP & Cihaz İzleme adımı; CSP altında ihlal yok) |
| Android birim | Yalnızca CI (yerelde derlenemez): `SharedLinks` `/u/`, `PackagePrivacyTest` (IP servisi yalnızca TelemetryReporter), `TelemetryParseTest` |

## ÇALIŞTIRILMAYAN
- Canlı `shadow-dfb6f`: kural/indeks/TTL dağıtımı, canlıda IP servisi (`ipwho.is`) erişimi/kotası, CSP konsol ihlalleri.
- Android arayüzü ve telemetri cihazda; ekran görüntüsü karşılaştırması (yeni ana ekran yalnızca CI'da derlenir).
- Gerçek IP/konum değerleri: bu ortamda IP servisi erişilemez; testler `bilinmiyor` yedeğini ve sahte yanıtı doğrular.
- Yük/kota (telemetri yazma maliyeti), Chromium dışı tarayıcılar, TalkBack.
