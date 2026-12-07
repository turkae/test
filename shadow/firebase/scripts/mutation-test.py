#!/usr/bin/env python3
"""Kural mutasyon testi: kritik güvenlik kurallarını bilerek zayıflatır ve testlerin KIRILDIĞINI doğrular.
Kırılmayan mutasyon = test boşluğu YA DA kasıtlı katmanlı savunma (eşdeğer mutant). Sonuç docs/MUTATION_TESTS.md'ye yazılır.
Kullanım (shadow/firebase içinde, Java + npm ci gerekir):  python3 scripts/mutation-test.py
"""
import pathlib, shutil, subprocess, tempfile, datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
RULES = ROOT / "firestore.rules"
OUT = ROOT.parent / "docs" / "MUTATION_TESTS.md"

MUTS = [
 ("Admin yetkisi allowlist yerine token claim'inden gelir",
  "&& exists(/databases/$(database)/documents/admin_allowlist/$(request.auth.uid));", "&& request.auth.token.get('admin', false) == true;"),
 ("Audit log zorunluluğu kaldırılır (auditOk her zaman true)",
  "      return id is string\n        && !exists(a)", "      return true || id is string\n        && !exists(a)"),
 ("Eski audit kaydı yeniden kullanılabilir (!exists kaldırılır)",
  "        && !exists(a)\n        && existsAfter(a)", "        && existsAfter(a)"),
 ("Yeniden kimlik doğrulama kontrolü kaldırılır",
  "return request.auth.token.auth_time >= request.time.toMillis() / 1000 - 300;", "return true;"),
 ("Kayıtlı hesap mesaj oluşturabilir (isAnon -> signedIn, yalnızca messages kuralında)",
  "allow create: if isAnon() && validMessageCreate(msgId);", "allow create: if signedIn() && validMessageCreate(msgId);"),
 ("Her giriş yapmış kullanıcı her mesajı okuyabilir",
  "allow get, list: if isOwner(resource.data.recipientUid) || isAdmin();\n      allow create: if isAnon() && validMessageCreate", "allow get, list: if signedIn();\n      allow create: if isAnon() && validMessageCreate"),
 ("Gönderen ipuçlarında Premium kapısı kaldırılır",
  "(isOwner(resource.data.recipientUid) && isPremium(request.auth.uid));\n      allow create: if isAnon() && validHintCreate", "(isOwner(resource.data.recipientUid));\n      allow create: if isAnon() && validHintCreate"),
 ("Dev Premium bayrağı ortamdan (environment) bağımsız çalışır",
  "        && get(s).data.premiumDevMode == true\n        && get(s).data.environment == 'development';", "        && get(s).data.premiumDevMode == true;"),
 ("Premium tema kontrolü kaldırılır", "return d.themeId == resource.data.themeId || d.themeId.matches('^t_.*') || isPremium(uid);", "return true;"),
 ("Hız sınırı sayaç artışı kontrolü kaldırılır", "request.resource.data.dayCount == resource.data.dayCount + 1 && request.resource.data.dayCount <= 30", "true"),
 ("Alıcı mesaj gövdesini değiştirebilir", "return changed.hasOnly(['favorite', 'archived', 'readAt', 'reply'])", "return changed.hasOnly(['favorite', 'archived', 'readAt', 'reply', 'body'])"),
 ("Kullanıcı kendi status'unu serbestçe değiştirebilir", "(!changed.hasAny(['status']) || d.status in ['active', 'frozen'])", "(true)"),
 ("Varsayılan reddet kuralı 'izin ver' olur", "      allow read, write: if false;\n    }\n  }\n}", "      allow read, write: if true;\n    }\n  }\n}"),
 ("Premium entitlement'ı admin olmayan yazabilir (yalnızca dış kapı)", "allow create: if isAdmin() && validEntitlementCreate(uid);", "allow create: if signedIn() && validEntitlementCreate(uid);"),
 ("Engellenen gönderen kontrolü kaldırılır", "        && !exists(blk)\n", ""),
 ("Rapor delil (bodySnapshot) doğrulaması kaldırılır", "        && d.bodySnapshot == msg.data.body\n", ""),
 ("Ziyaret kaydı saklama süresi (TTL) zorunluluğu kaldırılır", "        && expiresInAbout(d.expireAt, 180)          // ziyaret kayıtları ~180 gün saklanır\n", ""),
 ("Profil sahibi ziyaret kaydını kapatsa da kayıt yazılır (trackVisits)", "get(prof).data.privacy.trackVisits == true", "true"),
]

EXPLAIN = {
    "Kayıtlı hesap mesaj oluşturabilir (isAnon -> signedIn, yalnızca messages kuralında)":
        "Eşdeğer mutant (katmanlı savunma): mesaj aynı batch'te `message_hints` ve `sender_limits` yazılmasını da gerektirir; ikisi de `isAnon()` ister. "
        "Kayıtlı hesap bu iki belgeyi yazamadığı için mesajı da oluşturamaz. Test (`kayıtlı hesap mesaj GÖNDEREMEZ`) bu bütünsel davranışı doğrular.",
    "Premium entitlement'ı admin olmayan yazabilir (yalnızca dış kapı)":
        "Eşdeğer mutant (katmanlı savunma): `validEntitlementCreate` içindeki `adminCritical()` da `isAdmin()` ister; dış kapı gevşese de iç kapı reddeder.",
}

orig = RULES.read_text()
backup = pathlib.Path(tempfile.mkdtemp()) / "firestore.rules.orig"
shutil.copy(RULES, backup)
rows, survivors = [], []
try:
    for name, a, b in MUTS:
        if a not in orig:
            rows.append((name, "EŞLEŞME YOK", "")); survivors.append(name); continue
        RULES.write_text(orig.replace(a, b, 1))
        p = subprocess.run("npm run test:rules 2>&1 | grep -E 'Tests ' | tail -1", shell=True, capture_output=True, text=True, cwd=ROOT)
        res = p.stdout.strip()
        killed = "failed" in res
        rows.append((name, "YAKALANDI" if killed else "KURTULDU", res))
        if not killed: survivors.append(name)
        print(("YAKALANDI " if killed else "KURTULDU  ") + name + " -> " + res, flush=True)
finally:
    shutil.copy(backup, RULES)

OUT.write_text(
    "# Kural mutasyon testi\n\n"
    f"Üretim: `scripts/mutation-test.py` · {datetime.date.today()} · {len(MUTS)} mutasyon, {len(MUTS)-len(survivors)} yakalandı.\n\n"
    "Her satırda bir güvenlik kuralı bilerek zayıflatılır ve tüm test paketi çalıştırılır. **YAKALANDI** = en az bir test kırıldı "
    "(testler o kuralı gerçekten koruyor). **KURTULDU** = hiçbir test kırılmadı; ya test boşluğu ya da bilinçli katmanlı savunmadır (aşağıda açıklanır).\n\n"
    "| Mutasyon | Sonuç | Test çıktısı |\n|---|---|---|\n" + "\n".join(f"| {n} | {s} | {r} |" for n, s, r in rows) + "\n\n"
    "## Kurtulan mutasyonlar (açıklama)\n\n"
    + ("Yok.\n" if not survivors else "\n".join(f"- **{s}** — {EXPLAIN.get(s, 'AÇIKLANMAMIŞ: test boşluğu olabilir, incelenmeli.')}" for s in survivors) + "\n")
)
print("KURTULAN:", survivors)
