# Aşama 3 — Test raporu (hesap sistemi)

Aşağıdaki sayılar çalıştırılan testlerin çıktısındandır. **Hiçbiri canlı Firebase'e karşı değildir** (canlı proje yok); "emülatör" = Firebase Auth + Firestore Emulator + GERÇEK `firestore.rules`.

| Katman | Nerede çalıştı | Sonuç |
|---|---|---|
| Firestore kuralları (Aşama 2, değişmedi) | yerel + CI `firestore-rules` | 271/271 geçti |
| Web birim testleri (doğrulayıcılar, sayfalar, App) | yerel + CI `web` | 35/35 geçti (6 dosya) |
| Web entegrasyon (`accountService`, emülatör, gerçek kurallar) | yerel + CI `integration` | 29/29 geçti |
| Web uçtan uca (Chromium + gerçek arayüz + emülatör) | **yalnızca yerel** (Playwright CI'da yok) | 14/14 geçti |
| Android birim (doğrulayıcı, use case, ViewModel; sahte depo) | **yalnızca CI** `android` (`testDebugUnitTest`, `lintDebug`, `assembleDebug`) | CI başarılı (iş yeşil); ayrı test sayısı çıktısı okunmadı |
| Android ↔ Firebase (Auth/Firestore, gerçek veya emülatör) | **ÇALIŞTIRILMADI** | — |
| Web ↔ Android aynı hesapla çapraz giriş | **ÇALIŞTIRILMADI** (canlı proje gerekir) | — |

## Entegrasyon testlerinin kapsadığı (29)
Kayıt (belgeler birlikte oluşur), Auth hesabı geri alma (rollback), aynı adla 3 paralel kayıtta tek başarı, büyük/küçük harf çakışması, rezerve ad,
giriş/çıkış, çoklu cihaz, şifre sıfırlama (bilinmeyen kullanıcı sessiz), profil düzenleme, Premium tema reddi, yetki yükseltme denemeleri
(kendine Premium/admin, başkasının profili), kullanıcı adı değişimi (çakışma, 7 gün), anonim oturumun ayrılığı, dondurma/askıya alma,
hesap silme (yanlış şifre reddi, seed'li veriyle tam temizlik).
Mutasyon denemesi: servisten rollback ve yeniden doğrulama çıkarıldığında ilgili testler başarısız oldu (sonra geri alındı).

## E2E sırasında bulunan gerçek hata
Kayıt sırasında Auth hesabı oluşunca sayfa yönlendirilip form kapanıyor, rollback sonrası "kullanıcı adı alınmış" hatası kayboluyordu.
Web'de düzeltildi (E2E 14/14); Android'de baştan oturum durumu kayıt boyunca bastırılarak önlendi (bu Android davranışı için test **yok**).

## Bilinen boşluklar
- Android arayüzü (Compose) ve `FirebaseAccountRepository` otomatik test edilmedi; yalnızca derleme + sahte depo birim testleri.
- E2E CI'da koşmuyor (tarayıcı bağımlılığı); yerelde koşuldu.
- Android'in emülatöre karşı testi için cihaz/emülatör gerekir (Aşama 10 önerisi).
