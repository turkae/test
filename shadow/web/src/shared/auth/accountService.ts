import { FirestoreEntitlementProvider, loadPremiumStatus } from "../premium/premium";
import {
  createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, reauthenticateWithCredential, sendEmailVerification,
  sendPasswordResetEmail, signInAnonymously, signInWithEmailAndPassword, signOut, type Auth, type User,
} from "firebase/auth";
import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type Firestore,
} from "firebase/firestore";
import {
  isPremiumTheme, isValidAvatar, normalizeUsername, validateBio, validateDisplayName, validateEmail, validatePassword,
  validateUsername,
} from "../domain/validators";
import { PRIVACY_POLICY_VERSION, type Account, type PrivacySettings, type ProfileDoc, type UserDoc, type UserSettings } from "../domain/types";
import { AccountError, mapFirebaseError } from "./errors";
import { sha256Hex } from "../telemetry/telemetryService";

export interface Deps { auth: Auth; db: Firestore }

const DEFAULT_SETTINGS: UserSettings = { notifyMessages: true, notifyGames: true, notifySystem: true, showAsVisitor: false };
const DEFAULT_PRIVACY: PrivacySettings = { acceptingMessages: true, trackVisits: true, allowReactions: true };

function assertUsername(input: string): string {
  const err = validateUsername(input);
  if (err === "empty") throw new AccountError("username-empty");
  if (err === "format") throw new AccountError("username-format");
  if (err === "reserved") throw new AccountError("username-reserved");
  return normalizeUsername(input);
}

// ---------------------------------------------------------------------------------------------
// Kayıt / giriş
// ---------------------------------------------------------------------------------------------

export interface RegisterInput { email: string; password: string; username: string; displayName: string; locale: "tr" | "en"; avatarId?: string }

/**
 * HIZLI BAŞLANGIÇ: e-posta istenmez. Kullanıcı adı + avatar + şifre ile tek adımda hesap açılır; Firebase Auth için
 * kullanıcı adından türetilen, RFC 2606 gereği ASLA var olmayan bir adres (`<ad>@shadow.invalid`) kullanılır. Böylece Auth,
 * Firestore kuralları ve hesap silme akışı değişmeden çalışır. Sonuç: e-posta doğrulaması/şifre sıfırlama e-postası YOKTUR
 * (şifre unutulursa hesap kurtarılamaz; arayüz bunu açıkça söyler).
 */
export const SYNTH_EMAIL_DOMAIN = "shadow.invalid";
export const synthEmail = (username: string): string => `${normalizeUsername(username)}@${SYNTH_EMAIL_DOMAIN}`;
export const isSynthEmail = (email: string | null | undefined): boolean => !!email && email.toLowerCase().endsWith(`@${SYNTH_EMAIL_DOMAIN}`);

/** `email` verilirse gerçek adres kullanılır (şifre sıfırlama için); doğrulama GEREKMEZ ve gönderilmez. Verilmezse sentetik adres. */
export interface QuickRegisterInput { username: string; password: string; avatarId: string; locale: "tr" | "en"; email?: string }
export async function quickRegister(deps: Deps, input: QuickRegisterInput): Promise<RegisterResult> {
  const username = assertUsername(input.username);
  if (!validatePassword(input.password)) throw new AccountError("weak-password");
  const real = input.email?.trim().toLowerCase();
  if (real !== undefined && !validateEmail(real)) throw new AccountError("invalid-email");
  let user: User;
  try { user = (await createUserWithEmailAndPassword(deps.auth, real ?? synthEmail(username), input.password)).user; }
  catch (e) {
    const err = mapFirebaseError(e);
    throw err.code === "email-in-use" && real === undefined ? new AccountError("username-taken", undefined, e) : err;
  }
  try {
    if (!(await registrationsOpen(deps))) throw new AccountError("registrations-closed");
    await createAccountDocs(deps, user.uid, { username: input.username.trim(), usernameLower: username, displayName: input.username.trim(), locale: input.locale, avatarId: input.avatarId, ...(real ? { emailHash: await sha256Hex(real) } : {}) });
  } catch (e) { await rollbackAuth(deps, user); throw e; }
  return { uid: user.uid, verificationSent: false };
}

/** Giriş: "@" içeriyorsa e-posta, aksi halde kullanıcı adı (hızlı başlangıç hesapları). */
export async function loginWithIdentifier(deps: Deps, identifier: string, password: string) {
  const id = identifier.trim().replace(/^@/, "");
  if (id.includes("@")) return loginWithEmail(deps, id, password);
  if (validateUsername(id) !== null && validateUsername(id.toLowerCase()) !== null) throw new AccountError("invalid-credentials");
  if (password.length === 0) throw new AccountError("invalid-credentials");
  try {
    const u = (await signInWithEmailAndPassword(deps.auth, synthEmail(id), password)).user;
    await touchActive(deps, u.uid);
    return { uid: u.uid, emailVerified: true };
  } catch (e) { throw mapFirebaseError(e); }
}
export interface RegisterResult { uid: string; verificationSent: boolean }

/**
 * Kayıt akışı:
 *  1) Yerel doğrulama  2) Auth hesabı  3) users + profiles + usernames AYNI batch (kurallar bunu zorunlu kılar)
 *  4) Batch başarısızsa Auth hesabı GERİ ALINIR (yetim hesap bırakılmaz)  5) E-posta doğrulama gönderilir.
 * Kullanıcı adı çakışması kurallarda `create` reddi ile yakalanır (yarış durumunda bile iki kişi alamaz).
 */
export async function registerWithEmail(deps: Deps, input: RegisterInput): Promise<RegisterResult> {
  const username = assertUsername(input.username);
  if (!validateEmail(input.email)) throw new AccountError("invalid-email");
  if (!validatePassword(input.password)) throw new AccountError("weak-password");
  if (!validateDisplayName(input.displayName)) throw new AccountError("invalid-display-name");

  let user: User;
  try {
    user = (await createUserWithEmailAndPassword(deps.auth, input.email.trim(), input.password)).user;
  } catch (e) { throw mapFirebaseError(e); }

  try {
    // Yönetici yeni kayıtları kapattıysa (admin_settings/public.registrationsOpen=false) rules zaten reddeder; kullanıcıya net neden verilir.
    if (!(await registrationsOpen(deps))) throw new AccountError("registrations-closed");
    await createAccountDocs(deps, user.uid, { username: input.username.trim(), usernameLower: username, displayName: input.displayName.trim(), locale: input.locale, ...(input.avatarId ? { avatarId: input.avatarId } : {}) });
  } catch (e) {
    await rollbackAuth(deps, user);
    throw e;
  }
  let verificationSent = false;
  try { await sendEmailVerification(user); verificationSent = true; } catch { /* kayıt başarılı; doğrulama sonra yeniden gönderilebilir */ }
  return { uid: user.uid, verificationSent };
}

/** Okunamazsa/yoksa açık sayılır (asıl zorlama kurallardadır). */
export async function registrationsOpen(deps: Deps): Promise<boolean> {
  try { const s = await getDoc(doc(deps.db, "admin_settings", "public")); return !s.exists() || (s.data() as { registrationsOpen?: boolean }).registrationsOpen !== false; } catch { return true; }
}

async function rollbackAuth(deps: Deps, user: User) {
  try { await deleteUser(user); } catch { try { await signOut(deps.auth); } catch { /* yoksay */ } }
}

export interface NewAccountData { username: string; usernameLower: string; displayName: string; locale: "tr" | "en"; avatarId?: string; emailHash?: string }

/** users + usernames + profiles belgelerini tek batch'te oluşturur (kayıt ve "kaydı tamamla" için ortak). */
export async function createAccountDocs(deps: Deps, uid: string, d: NewAccountData): Promise<void> {
  const b = writeBatch(deps.db);
  b.set(doc(deps.db, "users", uid), {
    username: d.username, usernameLower: d.usernameLower, createdAt: serverTimestamp(), lastActiveAt: serverTimestamp(),
    status: "active", locale: d.locale, settings: DEFAULT_SETTINGS,
    consent: { privacyVersion: PRIVACY_POLICY_VERSION, at: serverTimestamp() }, usernameChangedAt: null,
  });
  b.set(doc(deps.db, "usernames", d.usernameLower), { uid, createdAt: serverTimestamp() });
  if (d.emailHash) b.set(doc(deps.db, "email_index", d.emailHash), { uid, createdAt: serverTimestamp() });
  b.set(doc(deps.db, "profiles", uid), {
    displayName: d.displayName, bio: "", avatarId: d.avatarId && isValidAvatar(d.avatarId) ? d.avatarId : "a01", themeId: "t_default", privacy: DEFAULT_PRIVACY,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  try { await b.commit(); } catch (e) {
    const err = mapFirebaseError(e);
    if (err.code === "permission") {
      // Neden reddedildi? Ad alınmış mı?
      try {
        if ((await getDoc(doc(deps.db, "usernames", d.usernameLower))).exists()) throw new AccountError("username-taken", undefined, e);
      } catch (inner) { if (inner instanceof AccountError) throw inner; }
    }
    throw err;
  }
}

/** Auth hesabı var ama users belgesi yok (kayıt yarıda kalmış): hesabı tamamlar. */
export async function completeRegistration(deps: Deps, input: { username: string; displayName: string; locale: "tr" | "en" }): Promise<void> {
  const u = deps.auth.currentUser;
  if (!u) throw new AccountError("not-signed-in");
  const lower = assertUsername(input.username);
  if (!validateDisplayName(input.displayName)) throw new AccountError("invalid-display-name");
  await createAccountDocs(deps, u.uid, { username: input.username.trim(), usernameLower: lower, displayName: input.displayName.trim(), locale: input.locale });
}

export async function loginWithEmail(deps: Deps, email: string, password: string): Promise<{ uid: string; emailVerified: boolean }> {
  if (!validateEmail(email)) throw new AccountError("invalid-email");
  if (password.length === 0) throw new AccountError("invalid-credentials");
  try {
    const u = (await signInWithEmailAndPassword(deps.auth, email.trim(), password)).user;
    await touchActive(deps, u.uid);
    return { uid: u.uid, emailVerified: u.emailVerified };
  } catch (e) { throw mapFirebaseError(e); }
}

export async function logout(deps: Deps): Promise<void> {
  try { await signOut(deps.auth); } catch (e) { throw mapFirebaseError(e); }
}

/** Hesap var/yok bilgisini sızdırmamak için çağıran taraf her zaman aynı nötr mesajı göstermelidir. */
export async function requestPasswordReset(deps: Deps, email: string): Promise<void> {
  if (!validateEmail(email)) throw new AccountError("invalid-email");
  try { await sendPasswordResetEmail(deps.auth, email.trim()); } catch (e) {
    const err = mapFirebaseError(e);
    if (err.code === "invalid-credentials" || err.code === "unknown") return;   // kullanıcı yok vb. → sessiz
    throw err;
  }
}

export async function resendVerification(deps: Deps): Promise<void> {
  const u = deps.auth.currentUser;
  if (!u) throw new AccountError("not-signed-in");
  try { await sendEmailVerification(u); } catch (e) { throw mapFirebaseError(e); }
}

/** Auth durumunu sunucudan yeniler (e-posta doğrulandı mı?). */
export async function refreshEmailVerified(deps: Deps): Promise<boolean> {
  const u = deps.auth.currentUser;
  if (!u) return false;
  await u.reload();
  return u.emailVerified;
}

export async function touchActive(deps: Deps, uid: string): Promise<void> {
  try { await updateDoc(doc(deps.db, "users", uid), { lastActiveAt: serverTimestamp() }); } catch { /* askıdaki/eksik hesapta sessiz */ }
}

// ---------------------------------------------------------------------------------------------
// Okuma
// ---------------------------------------------------------------------------------------------

/** Sahibin kendi hesabı. `premium` YALNIZCA OKUNUR gösterimdir; yetkiyi kurallar belirler. */
export async function loadAccount(deps: Deps, uid: string): Promise<Account | null> {
  const [u, p] = await Promise.all([getDoc(doc(deps.db, "users", uid)), getDoc(doc(deps.db, "profiles", uid))]);
  if (!u.exists()) return null;
  const user = u.data() as UserDoc;
  const prem = await loadPremiumStatus(new FirestoreEntitlementProvider(deps.db), uid, user.status);
  return { uid, user, profile: p.exists() ? (p.data() as ProfileDoc) : null, premium: prem.active, premiumSource: prem.source };
}

// ---------------------------------------------------------------------------------------------
// Profil
// ---------------------------------------------------------------------------------------------

export interface ProfileUpdate { displayName?: string; bio?: string; avatarId?: string; themeId?: string; privacy?: PrivacySettings; prompt?: string; /** Kart başlık işareti (≤12; boş = gizle). */ mark?: string | null; /** JPEG data URL; `null` = fotoğrafı kaldır. */ photo?: string | null }

export async function updateProfile(deps: Deps, uid: string, u: ProfileUpdate): Promise<void> {
  if (u.displayName !== undefined && !validateDisplayName(u.displayName)) throw new AccountError("invalid-display-name");
  if (u.bio !== undefined && !validateBio(u.bio)) throw new AccountError("invalid-bio");
  if (u.avatarId !== undefined && !isValidAvatar(u.avatarId)) throw new AccountError("invalid-avatar");
  if (u.prompt !== undefined && [...u.prompt].length > 80) throw new AccountError("invalid-bio");
  if (typeof u.mark === "string" && [...u.mark].length > 12) throw new AccountError("invalid-bio");
  if (typeof u.photo === "string" && (!u.photo.startsWith("data:image/jpeg;base64,") || u.photo.length > 60000)) throw new AccountError("invalid-avatar");
  try {
    await updateDoc(doc(deps.db, "profiles", uid), { ...u, ...(u.photo === null ? { photo: deleteField() } : {}), ...(u.mark === null ? { mark: deleteField() } : {}), ...(u.displayName ? { displayName: u.displayName.trim() } : {}), updatedAt: serverTimestamp() });
  } catch (e) {
    const err = mapFirebaseError(e);
    if (err.code === "permission" && u.themeId && isPremiumTheme(u.themeId)) throw new AccountError("premium-required", undefined, e);
    throw err;
  }
}

export async function updateSettings(deps: Deps, uid: string, s: { settings?: UserSettings; locale?: "tr" | "en" }): Promise<void> {
  try { await updateDoc(doc(deps.db, "users", uid), { ...s }); } catch (e) { throw mapFirebaseError(e); }
}

/**
 * Kullanıcı adı değişimi: yeni ad rezerve edilir, eski ad bırakılır, kullanıcı belgesi güncellenir — TEK batch.
 * Kurallar: 7 günde bir, benzersizlik, rezerve adlar. Başarısızlıkta hiçbir şey değişmez.
 */
export async function changeUsername(deps: Deps, uid: string, newName: string, current: UserDoc): Promise<void> {
  const lower = assertUsername(newName);
  if (lower === current.usernameLower) return;
  const b = writeBatch(deps.db);
  b.update(doc(deps.db, "users", uid), { username: newName.trim(), usernameLower: lower, usernameChangedAt: serverTimestamp() });
  b.set(doc(deps.db, "usernames", lower), { uid, createdAt: serverTimestamp() });
  b.delete(doc(deps.db, "usernames", current.usernameLower));
  try { await b.commit(); } catch (e) {
    const err = mapFirebaseError(e);
    if (err.code === "permission") {
      try {
        if ((await getDoc(doc(deps.db, "usernames", lower))).exists()) throw new AccountError("username-taken", undefined, e);
      } catch (inner) { if (inner instanceof AccountError) throw inner; }
      const last = current.usernameChangedAt;
      if (last && Date.now() - last.toMillis() < 7 * 24 * 3600 * 1000) throw new AccountError("cooldown", undefined, e);
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------------------------
// Dondurma / silme
// ---------------------------------------------------------------------------------------------

export async function freezeAccount(deps: Deps, uid: string): Promise<void> {
  try { await updateDoc(doc(deps.db, "users", uid), { status: "frozen" }); } catch (e) { throw mapFirebaseError(e); }
}
/** Yalnızca kullanıcının KENDİ dondurduğu hesap geri açılır; admin askıya aldıysa kurallar reddeder. */
export async function unfreezeAccount(deps: Deps, uid: string): Promise<void> {
  try { await updateDoc(doc(deps.db, "users", uid), { status: "active", lastActiveAt: serverTimestamp() }); } catch (e) { throw mapFirebaseError(e); }
}

async function deleteQueryInChunks(db: Firestore, q: ReturnType<typeof query>): Promise<number> {
  const snap = await getDocs(q);
  let n = 0;
  for (let i = 0; i < snap.docs.length; i += 400) {
    const b = writeBatch(db);
    snap.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
    await b.commit();
    n += Math.min(400, snap.docs.length - i);
  }
  return n;
}

export interface DeleteReport { messages: number; reactions: number; blocks: number; notifications: number; activity: number; sessions: number }

/**
 * Hesap silme (geri alınamaz). Sıra önemlidir (kurallar `active/frozen` hesabın silmesine izin verir):
 *  0) Şifreyle yeniden kimlik doğrulama  1) Bağlı veriler  2) profil + usernames + users (tek batch)  3) Auth hesabı.
 * Kısmi hata: 1–2 başarısızsa hesap hâlâ giriş yapabilir ve işlem tekrarlanabilir. 2 başarılı, 3 başarısızsa
 * veri silinmiştir; Auth hesabı kalır (tekrar silme denenir). Sınırlar docs/SECURITY.md'de.
 */
export async function deleteAccount(deps: Deps, uid: string, password: string): Promise<DeleteReport> {
  const u = deps.auth.currentUser;
  if (!u || u.uid !== uid || !u.email) throw new AccountError("not-signed-in");
  try { await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, password)); } catch (e) { throw mapFirebaseError(e); }

  const { db } = deps;
  const report: DeleteReport = { messages: 0, reactions: 0, blocks: 0, notifications: 0, activity: 0, sessions: 0 };
  try {
    // Mesajlar + ipuçları (ipucu kimliği = mesaj kimliği; Premium olmayan liste okuyamaz, bu yüzden tek tek ve hata yutarak)
    const msgs = await getDocs(query(collection(db, "messages"), where("recipientUid", "==", uid)));
    await Promise.allSettled(msgs.docs.map((m) => deleteDoc(doc(db, "message_hints", m.id))));
    for (let i = 0; i < msgs.docs.length; i += 400) {
      const b = writeBatch(db); msgs.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref)); await b.commit();
    }
    report.messages = msgs.size;
    report.reactions = await deleteQueryInChunks(db, query(collection(db, "message_reactions"), where("reactorUid", "==", uid)));
    report.blocks = await deleteQueryInChunks(db, query(collection(db, "blocked_users"), where("ownerUid", "==", uid)));
    report.notifications = await deleteQueryInChunks(db, query(collection(db, "notifications"), where("uid", "==", uid)));
    report.activity = await deleteQueryInChunks(db, query(collection(db, "user_activity"), where("uid", "==", uid)));
    const sessions = await getDocs(query(collection(db, "game_sessions"), where("ownerUid", "==", uid)));
    for (const s of sessions.docs) {
      await deleteQueryInChunks(db, query(collection(db, "game_sessions", s.id, "answers")));
      const b = writeBatch(db); b.delete(s.ref); await b.commit();
    }
    report.sessions = sessions.size;

    const me = await getDoc(doc(db, "users", uid));
    const lower = me.exists() ? (me.data() as UserDoc).usernameLower : null;
    const fin = writeBatch(db);
    fin.delete(doc(db, "profiles", uid));
    if (lower) fin.delete(doc(db, "usernames", lower));
    if (u.email && !u.email.endsWith("@shadow.invalid")) fin.delete(doc(db, "email_index", await sha256Hex(u.email.toLowerCase())));
    fin.delete(doc(db, "users", uid));
    await fin.commit();
  } catch (e) { throw mapFirebaseError(e); }

  try { await deleteUser(u); } catch (e) { throw mapFirebaseError(e); }
  return report;
}

// ---------------------------------------------------------------------------------------------
// Genel profil + anonim oturum
// ---------------------------------------------------------------------------------------------

/**
 * Anonim GÖNDEREN/ZİYARETÇİ oturumu: ayrı Auth örneğinde anonim giriş. Kayıtlı hesap oturumundan bağımsızdır.
 * `auth` olarak getSenderAuth() verilmelidir.
 */
export async function ensureAnonymousSession(senderAuth: Auth): Promise<User> {
  if (senderAuth.currentUser?.isAnonymous) return senderAuth.currentUser;
  try { return (await signInAnonymously(senderAuth)).user; } catch (e) { throw mapFirebaseError(e); }
}

export interface PublicProfile { uid: string; username: string; profile: ProfileDoc }
export type ProfileLookup =
  | { status: "ok"; profile: PublicProfile }
  | { status: "closed"; username: string }      // kullanıcı adı var ama profil görünmez (dondurulmuş/askıda/yasaklı): form KAPALI
  | { status: "notfound" };

/**
 * Kullanıcı adından herkese açık profili çözer. Ad kayıtlı ama profil okunamıyorsa (hesap aktif değil) "closed" döner:
 * arayüz "bulunamadı" yerine "şu an mesaj almıyor" bilgisi verir. Ad kaydı zaten herkese açık `get` ile okunabilir (SECURITY B-13).
 */
export async function resolveProfile(senderDeps: Deps, username: string): Promise<ProfileLookup> {
  const lower = normalizeUsername(username);
  if (validateUsername(lower) !== null) return { status: "notfound" };
  await ensureAnonymousSession(senderDeps.auth);
  let uid: string;
  try {
    const un = await getDoc(doc(senderDeps.db, "usernames", lower));
    if (!un.exists()) return { status: "notfound" };
    uid = (un.data() as { uid: string }).uid;
  } catch (e) { throw mapFirebaseError(e); }
  try {
    const p = await getDoc(doc(senderDeps.db, "profiles", uid));
    return p.exists() ? { status: "ok", profile: { uid, username: lower, profile: p.data() as ProfileDoc } } : { status: "closed", username: lower };
  } catch (e) {
    const err = mapFirebaseError(e);
    if (err.code === "permission") return { status: "closed", username: lower };
    throw err;
  }
}

/** Geriye uyumlu: yalnızca görünür profili döndürür, aksi halde null. */
export async function getPublicProfile(senderDeps: Deps, username: string): Promise<PublicProfile | null> {
  const r = await resolveProfile(senderDeps, username);
  return r.status === "ok" ? r.profile : null;
}

/** Kayıtta canlı kontrol: kullanıcı adı alınmış mı? Okunamazsa (ağ/kural) "bilinmiyor" (null) döner; asıl zorlama kayıtta yapılır. */
export async function isUsernameTaken(deps: Deps, lower: string): Promise<boolean | null> {
  try { return (await getDoc(doc(deps.db, "usernames", lower))).exists(); } catch { return null; }
}
/** Kayıtta canlı kontrol: e-posta kayıtlı mı? (`email_index/{sha256}`; e-posta düz metin saklanmaz.) */
export async function isEmailTaken(deps: Deps, email: string): Promise<boolean | null> {
  try { return (await getDoc(doc(deps.db, "email_index", await sha256Hex(email.trim().toLowerCase())))).exists(); } catch { return null; }
}

/**
 * Eski hesaplar (e-posta dizini eklenmeden önce açılanlar) için: giriş yapan kullanıcı kendi e-postasını dizine yazar,
 * böylece kayıt sihirbazı bu e-postayı canlı olarak "kayıtlı" gösterebilir. Hata sessizce yok sayılır.
 */
export async function ensureEmailIndex(deps: Deps, user: User): Promise<void> {
  try {
    const email = user.email?.toLowerCase();
    if (!email || email.endsWith(`@${SYNTH_EMAIL_DOMAIN}`)) return;
    const ref = doc(deps.db, "email_index", await sha256Hex(email));
    if (!(await getDoc(ref)).exists()) await setDoc(ref, { uid: user.uid, createdAt: serverTimestamp() });
  } catch { /* yoksay */ }
}
