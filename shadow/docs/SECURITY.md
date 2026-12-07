# Güvenlik notları ve Spark sınırlamaları

Bu belge, güvenlik özelliklerinin **gerçekte** nereye kadar korunduğunu dürüstçe listeler.

## Aşama 1 durumu
- Firestore kuralı: her şey reddedilir (`firebase/firestore.rules`). 33 senaryo Firestore Emulator'da test edilir
  (anonim, giriş yapmış ve "admin" claim'i taklit eden istemci dahil).
- Admin paneli: kimlik doğrulama henüz yoktur; ekran tamamen kilitlidir ve veri içermez.
- Depoda gizli anahtar yoktur; `.env*` ve `google-services.json` ignore edilir; CI'da basit bir anahtar taraması çalışır.

## Spark planında sunucu tarafı garantisi VERİLEMEYEN işlemler
Cloud Functions olmadığı için aşağıdakiler yalnızca Rules + istemci ile sağlanır; bunlar "tam güvenli" değildir:

| Konu | Gerçek durum | Azaltım |
|---|---|---|
| Küfür/hakaret filtresi | İstemcide çalışır; değiştirilmiş istemci atlatabilir | Rules'ta uzunluk/biçim doğrulaması, raporlama, admin moderasyonu |
| Mesaj gönderim limiti | Rules'ta zaman damgalı sayaç belgesiyle; yeni anonim hesapla aşılabilir | App Check, anonim oturum başına limit, şüpheli olay kaydı |
| İstemci analitiği (ziyaret vb.) | İstemci beyanıdır, **doğrulanmamış veri** olarak etiketlenir ve şişirilebilir | Rules'ta alan doğrulaması, yönetici arayüzünde "istemci beyanı" notu |
| Başka kullanıcının Auth hesabını silme/devre dışı bırakma | Admin SDK gerekir; istemciden yapılamaz | Firestore `status` alanı + Rules ile erişim kesme; Auth silme Console'dan |
| Premium (gerçek abonelik) | Ödeme doğrulaması sunucu ister | Geliştirme modu yalnızca admin ayarıyla açılan bayrak; üretimde yalnızca admin yazar |
| Arka plan push | Gönderen sunucu gerekir | İlk sürümde yalnızca uygulama içi bildirim |
| Admin yetkisi | Sunucu gerekmez: `admin_allowlist` belgesi (yalnızca Console) + Rules | Kullanıcının yazabildiği hiçbir alan yetki vermez |

## İlkeler
IP adresi ve cihaz parmak izi toplanmaz. Ziyaretçi analizi yalnızca genel kategoriler (işletim sistemi, tarayıcı, ekran türü,
kaynak) içerir. Kesin konum veya kimlik tespiti iddiası yapılmaz. Mesajlar uçtan uca şifreli değildir; yönetici moderasyon için
içeriğe erişebilir ve bu gizlilik politikasında açıkça belirtilecektir (Aşama 10). Hukuki metinler taslak olacaktır; yayından
önce bir hukukçu tarafından incelenmelidir.
