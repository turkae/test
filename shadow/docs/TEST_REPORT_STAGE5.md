# Aşama 5 — Test raporu (ziyaretçi analitiği / "Kim baktı?")

Sayılar çalıştırılan testlerin çıktısındandır. **Hiçbiri canlı Firebase'e karşı değildir.** "Emülatör" = Firebase Auth + Firestore Emulator + GERÇEK `firestore.rules` (kurallar bu aşamada DEĞİŞMEDİ).

| Katman | Nerede çalıştı | Sonuç |
|---|---|---|
| Firestore kuralları (Aşama 2, değişmedi) | yerel | 271/271 geçti |
| Web birim (+1: profil sayfası ziyaret kaydını yalnızca görünür profilde ve yalnızca kaba kategorilerle çağırır) | yerel | 63/63 geçti |
| Web entegrasyon (hesap 29 + mesajlaşma 21 + **ziyaret/analitik 15**, emülatör, gerçek kurallar) | yerel | 65/65 geçti |
| Web uçtan uca (Chromium + gerçek arayüz + emülatör) | **yalnızca yerel** | 25/25 geçti (1 yeni adım) |
| Android birim (+11 `@Test`: toplulaştırma, use case, ViewModel kilit/hata/silme) | **yalnızca CI** `android` | aşağıdaki CI sonucuna bakın |
| Android ↔ Firebase (gerçek/emülatör), cihazda elle deneme, Compose ekranı | **ÇALIŞTIRILMADI** | — |
| Canlı `shadow-dfb6f` projesinde herhangi bir test | **ÇALIŞTIRILMADI** (bu oturumun erişimi yok) | — |

## Entegrasyon (15) kapsamı
- Anonim ziyaretçi kaydı yazılır: yalnızca kaba kategoriler; alan listesi birebir doğrulandı (IP/UA/kimlik alanı yok); `trust=client_reported`; `expireAt` ≈ 180 gün; kimlik (`visitorUid`) yok.
- Kendi profili: istemci atlar; kural kendi UID'siyle yazmayı reddeder.
- `trackVisits=false`: istemci atlar; istemci kontrolü zorla aşılsa bile **kural reddeder**.
- Dondurulmuş hesap: profil "closed", kayıt yok. Askıdaki hesap: kural reddeder.
- Aynı gün tekrar: sekme içi tekrar atlanır; <30 sn sayaç artmaz (sessiz); ≥30 sn artar; sayaç ≤50, diğer alanlar değiştirilemez, başkası adına yazılamaz.
- Anonim oturum `visitorUid` yazamaz.
- Premium kilidi: Premium olmayan sahibin sorgusu reddedilir → "locked"; kullanıcı kendi `premium_entitlements` ve `admin_settings/public` belgesini **yazamaz**; yönetici (seed) Premium verince istatistik görünür; `premiumDevMode` yalnızca `environment=development` iken kilidi açar, `production`'da açmaz.
- Başka kullanıcı ve ziyaretçinin kendisi kayıtları okuyamaz. Sahibi kayıtlarını silebilir.
- Saf toplulaştırma: bugün/7/30 gün pencereleri, sayaç ağırlığı, dağılımlar, boş liste.

## Mutasyon denemeleri (elle, dosya geri alındı)
1. Kuraldan `trackVisits == true` koşulu kaldırıldı → "trackVisits kapalıyken kayıt yazılmaz" testi başarısız oldu.
2. `visits` okumasından `isPremium` koşulu kaldırıldı → 2 Premium kilidi testi başarısız oldu.

## E2E'de keşfedilen davranış
Profil düzenleme adımında "Profil ziyaretlerini kaydet" kapatılmıştı; önceki ziyaretler gerçekten **kaydedilmedi** (toplam 0 + "Ziyaret kaydı kapalı" uyarısı). Açılıp mobil (iPhone UA, Instagram kaynağı) ziyaretçi gelince toplam 1, kaynak Instagram, OS iOS göründü; "DOĞRULANMAMIŞ" ibaresi var, kimlik/"kişi baktı" ifadesi yok; "sil" düğmesi kayıtları temizledi.

## Bilinen boşluklar
- Android Compose ekranı ve `FirebaseVisitRepository` otomatik test edilmedi (sahte depo + derleme/lint CI'da).
- E2E CI'da koşmuyor. Android'de ziyaret yazma yok (bilinçli).
- `VisitorsPage` için ayrı bileşen birim testi yok; E2E kapsıyor.
- Sınırlar: [SECURITY G](SECURITY.md).
