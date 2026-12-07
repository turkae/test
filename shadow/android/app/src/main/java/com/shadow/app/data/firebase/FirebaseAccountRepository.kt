package com.shadow.app.data.firebase

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.shadow.app.domain.AccountRepository
import com.shadow.app.domain.NewAccount
import com.shadow.app.domain.ProfileUpdate
import com.shadow.app.domain.Validators
import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.model.AccountStatus
import com.shadow.app.domain.model.EntitlementSnapshot
import com.shadow.app.domain.model.PremiumPolicy
import com.shadow.app.domain.model.PublicSettingsSnapshot
import com.shadow.app.domain.model.PrivacySettings
import com.shadow.app.domain.model.SessionState
import com.shadow.app.domain.model.UserSettings
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.mapLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.tasks.await
import javax.inject.Inject
import javax.inject.Singleton

const val PRIVACY_POLICY_VERSION = "0.1-taslak"

/**
 * Web ile AYNI Firebase Auth hesabı ve AYNI Firestore belge şekilleri (shadow/web/src/shared/auth/accountService.ts).
 * Güvenlik sınırı istemci değil firestore.rules'tır; buradaki denetimler yalnızca erken/anlaşılır geri bildirim içindir.
 *
 * Bu uygulamada anonim oturum AÇILMAZ. Anonim gönderici oturumu (Aşama 4) ayrı bir FirebaseApp örneğinde
 * açılacaktır; böylece kayıtlı hesap oturumu ile karışmaz (web'deki `shadow-anon-sender` ile aynı ilke).
 */
@Singleton
class FirebaseAccountRepository @Inject constructor(
    @ApplicationContext private val context: Context,
) : AccountRepository {

    private val refreshTick = MutableStateFlow(0)
    /** Kayıt sürerken oturum durumu bastırılır: Auth hesabı oluşup belgeler yazılana kadar ara ekran gösterilmez. */
    private val registering = MutableStateFlow(false)

    private fun configured() = FirebaseApp.getApps(context).isNotEmpty()
    private fun auth(): FirebaseAuth {
        if (!configured()) throw AccountException(AccountErrorCode.NOT_CONFIGURED)
        return FirebaseAuth.getInstance()
    }
    private fun db(): FirebaseFirestore {
        if (!configured()) throw AccountException(AccountErrorCode.NOT_CONFIGURED)
        return FirebaseFirestore.getInstance()
    }

    // ---------------------------------------------------------------------------------------- oturum

    @OptIn(ExperimentalCoroutinesApi::class)
    override fun session(): Flow<SessionState> {
        if (!configured()) return flowOf(SessionState.NotConfigured)
        val users: Flow<FirebaseUser?> = callbackFlow {
            val a = FirebaseAuth.getInstance()
            val l = FirebaseAuth.AuthStateListener { trySend(it.currentUser) }
            a.addAuthStateListener(l)
            awaitClose { a.removeAuthStateListener(l) }
        }
        return combine(users, refreshTick, registering) { u, _, reg -> u to reg }
            .mapLatest { (u, reg) -> if (reg) SessionState.SignedOut else resolve(u) }
    }

    override suspend fun refresh() { refreshTick.update { it + 1 } }

    private suspend fun resolve(u: FirebaseUser?): SessionState {
        if (u == null) return SessionState.SignedOut
        return try {
            loadAccount(u)?.let { SessionState.Ready(it) } ?: SessionState.NeedsProfile(u.uid)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            SessionState.NeedsProfile(u.uid)
        }
    }

    private suspend fun loadAccount(u: FirebaseUser): Account? {
        val d = db()
        val user = d.collection("users").document(u.uid).get().await()
        if (!user.exists()) return null
        val profile = d.collection("profiles").document(u.uid).get().await()
        val ent = d.collection("premium_entitlements").document(u.uid).get().await()
        // Geliştirme modu bayrağı: herkese okunur belge; okunamazsa/yoksa Premium'a katkısı yoktur (güvenli varsayılan).
        val settings = try { d.collection("admin_settings").document("public").get().await() } catch (ignored: Exception) { null }
        return toAccount(u, user, profile, ent, settings)
    }

    @Suppress("UNCHECKED_CAST")
    private fun toAccount(u: FirebaseUser, user: DocumentSnapshot, profile: DocumentSnapshot, ent: DocumentSnapshot, settings: DocumentSnapshot?): Account {
        val s = (user.get("settings") as? Map<String, Any?>).orEmpty()
        val p = (profile.get("privacy") as? Map<String, Any?>).orEmpty()
        val expires = ent.getTimestamp("expiresAt")?.toDate()?.time
        val premium = PremiumPolicy.evaluate(
            status = AccountStatus.parse(user.getString("status")),
            entitlement = if (ent.exists()) EntitlementSnapshot(ent.getBoolean("active") == true, expires) else null,
            settings = if (settings != null && settings.exists()) PublicSettingsSnapshot(settings.getString("environment"), settings.getBoolean("premiumDevMode")) else null,
            nowMillis = System.currentTimeMillis(),
        )
        return Account(
            uid = u.uid,
            username = user.getString("username").orEmpty(),
            usernameLower = user.getString("usernameLower").orEmpty(),
            displayName = profile.getString("displayName").orEmpty(),
            bio = profile.getString("bio").orEmpty(),
            prompt = profile.getString("prompt").orEmpty(),
            avatarId = profile.getString("avatarId") ?: "a01",
            themeId = profile.getString("themeId") ?: "t_default",
            privacy = PrivacySettings(
                acceptingMessages = p["acceptingMessages"] as? Boolean ?: true,
                trackVisits = p["trackVisits"] as? Boolean ?: true,
                allowReactions = p["allowReactions"] as? Boolean ?: true,
            ),
            settings = UserSettings(
                notifyMessages = s["notifyMessages"] as? Boolean ?: true,
                notifyGames = s["notifyGames"] as? Boolean ?: true,
                notifySystem = s["notifySystem"] as? Boolean ?: true,
                showAsVisitor = s["showAsVisitor"] as? Boolean ?: false,
            ),
            status = AccountStatus.parse(user.getString("status")),
            locale = user.getString("locale") ?: "tr",
            createdAtMillis = user.getTimestamp("createdAt")?.toDate()?.time,
            lastActiveAtMillis = user.getTimestamp("lastActiveAt")?.toDate()?.time,
            usernameChangedAtMillis = user.getTimestamp("usernameChangedAt")?.toDate()?.time,
            premium = premium.active,
            premiumSource = premium.source,
            emailVerified = u.isEmailVerified,
            email = u.email,
        )
    }

    // ------------------------------------------------------------------------------ kayıt / giriş

    /**
     * 1) Auth hesabı  2) users + usernames + profiles AYNI batch  3) batch başarısızsa Auth hesabı GERİ ALINIR
     * 4) doğrulama e-postası. Kullanıcı adı çakışması kurallarda `create` reddi ile yakalanır.
     */
    override suspend fun register(input: NewAccount) {
        val lower = Validators.normalizeUsername(input.username)
        registering.value = true
        try {
            val created: FirebaseUser? = try {
                auth().createUserWithEmailAndPassword(input.email.trim(), input.password).await().user
            } catch (e: Exception) { throw mapFirebaseError(e) }
            val user = created ?: throw AccountException(AccountErrorCode.UNKNOWN)
            try {
                createAccountDocs(user.uid, input.username.trim(), lower, input.displayName.trim(), input.locale)
            } catch (e: Exception) {
                rollback(user)
                throw mapFirebaseError(e)
            }
            try { user.sendEmailVerification().await() } catch (ignored: Exception) { /* kayıt başarılı; sonra yeniden gönderilebilir */ }
        } finally {
            registering.value = false
        }
    }

    private suspend fun rollback(user: FirebaseUser) {
        try { user.delete().await() } catch (ignored: Exception) { try { auth().signOut() } catch (ignored: Exception) { /* yoksay */ } }
    }

    private suspend fun createAccountDocs(uid: String, username: String, lower: String, displayName: String, locale: String) {
        val d = db()
        val b = d.batch()
        b.set(d.collection("users").document(uid), mapOf(
            "username" to username, "usernameLower" to lower,
            "createdAt" to FieldValue.serverTimestamp(), "lastActiveAt" to FieldValue.serverTimestamp(),
            "status" to "active", "locale" to locale,
            "settings" to mapOf("notifyMessages" to true, "notifyGames" to true, "notifySystem" to true, "showAsVisitor" to false),
            "consent" to mapOf("privacyVersion" to PRIVACY_POLICY_VERSION, "at" to FieldValue.serverTimestamp()),
            "usernameChangedAt" to null,
        ))
        b.set(d.collection("usernames").document(lower), mapOf("uid" to uid, "createdAt" to FieldValue.serverTimestamp()))
        b.set(d.collection("profiles").document(uid), mapOf(
            "displayName" to displayName, "bio" to "", "avatarId" to "a01", "themeId" to "t_default",
            "privacy" to mapOf("acceptingMessages" to true, "trackVisits" to true, "allowReactions" to true),
            "createdAt" to FieldValue.serverTimestamp(), "updatedAt" to FieldValue.serverTimestamp(),
        ))
        try { b.commit().await() } catch (e: Exception) {
            val err = mapFirebaseError(e)
            if (err.code == AccountErrorCode.PERMISSION && usernameExists(lower)) throw AccountException(AccountErrorCode.USERNAME_TAKEN, e)
            throw err
        }
    }

    private suspend fun usernameExists(lower: String): Boolean =
        try { db().collection("usernames").document(lower).get().await().exists() } catch (ignored: Exception) { false }

    override suspend fun completeRegistration(username: String, displayName: String, locale: String) {
        val u = auth().currentUser ?: throw AccountException(AccountErrorCode.NOT_SIGNED_IN)
        createAccountDocs(u.uid, username.trim(), Validators.normalizeUsername(username), displayName.trim(), locale)
        refresh()
    }

    override suspend fun login(email: String, password: String) {
        try {
            val u = auth().signInWithEmailAndPassword(email.trim(), password).await().user
            if (u != null) touchActive(u.uid)
        } catch (e: Exception) { throw mapFirebaseError(e) }
    }

    private suspend fun touchActive(uid: String) {
        try { db().collection("users").document(uid).update("lastActiveAt", FieldValue.serverTimestamp()).await() } catch (ignored: Exception) { /* sessiz */ }
    }

    override suspend fun logout() {
        try { auth().signOut() } catch (e: Exception) { throw mapFirebaseError(e) }
    }

    /** Hesap var/yok bilgisi sızdırılmaz: bilinmeyen kullanıcı hatası sessizce yutulur. */
    override suspend fun sendPasswordReset(email: String) {
        try { auth().sendPasswordResetEmail(email.trim()).await() } catch (e: Exception) {
            val err = mapFirebaseError(e)
            if (err.code == AccountErrorCode.INVALID_CREDENTIALS || err.code == AccountErrorCode.UNKNOWN) return
            throw err
        }
    }

    override suspend fun resendVerification() {
        val u = auth().currentUser ?: throw AccountException(AccountErrorCode.NOT_SIGNED_IN)
        try { u.sendEmailVerification().await() } catch (e: Exception) { throw mapFirebaseError(e) }
    }

    override suspend fun reloadEmailVerified(): Boolean {
        val u = auth().currentUser ?: return false
        try { u.reload().await() } catch (e: Exception) { throw mapFirebaseError(e) }
        refresh()
        return u.isEmailVerified
    }

    // ------------------------------------------------------------------------------------ profil

    override suspend fun updateProfile(uid: String, update: ProfileUpdate) {
        val m = HashMap<String, Any>()
        update.displayName?.let { m["displayName"] = it.trim() }
        update.bio?.let { m["bio"] = it }
        update.prompt?.let { m["prompt"] = it.take(80) }
        update.avatarId?.let { m["avatarId"] = it }
        update.themeId?.let { m["themeId"] = it }
        update.privacy?.let {
            m["privacy"] = mapOf("acceptingMessages" to it.acceptingMessages, "trackVisits" to it.trackVisits, "allowReactions" to it.allowReactions)
        }
        m["updatedAt"] = FieldValue.serverTimestamp()
        try { db().collection("profiles").document(uid).update(m).await() } catch (e: Exception) {
            val err = mapFirebaseError(e)
            if (err.code == AccountErrorCode.PERMISSION && update.themeId != null && Validators.isPremiumTheme(update.themeId)) {
                throw AccountException(AccountErrorCode.PREMIUM_REQUIRED, e)
            }
            throw err
        }
        refresh()
    }

    override suspend fun updateSettings(uid: String, settings: UserSettings) {
        try {
            db().collection("users").document(uid).update(
                "settings", mapOf(
                    "notifyMessages" to settings.notifyMessages, "notifyGames" to settings.notifyGames,
                    "notifySystem" to settings.notifySystem, "showAsVisitor" to settings.showAsVisitor,
                ),
            ).await()
        } catch (e: Exception) { throw mapFirebaseError(e) }
        refresh()
    }

    /** Yeni ad rezerve edilir, eski ad bırakılır, kullanıcı belgesi güncellenir — TEK batch. Başarısızlıkta hiçbir şey değişmez. */
    override suspend fun changeUsername(account: Account, newUsername: String) {
        val d = db()
        val lower = Validators.normalizeUsername(newUsername)
        val b = d.batch()
        b.update(d.collection("users").document(account.uid), mapOf(
            "username" to newUsername.trim(), "usernameLower" to lower, "usernameChangedAt" to FieldValue.serverTimestamp(),
        ))
        b.set(d.collection("usernames").document(lower), mapOf("uid" to account.uid, "createdAt" to FieldValue.serverTimestamp()))
        b.delete(d.collection("usernames").document(account.usernameLower))
        try { b.commit().await() } catch (e: Exception) {
            val err = mapFirebaseError(e)
            if (err.code == AccountErrorCode.PERMISSION) {
                if (usernameExists(lower)) throw AccountException(AccountErrorCode.USERNAME_TAKEN, e)
                val last = account.usernameChangedAtMillis
                if (last != null && System.currentTimeMillis() - last < Validators.USERNAME_COOLDOWN_MILLIS) {
                    throw AccountException(AccountErrorCode.COOLDOWN, e)
                }
            }
            throw err
        }
        refresh()
    }

    // ------------------------------------------------------------------------- dondurma / silme

    override suspend fun freeze(uid: String) {
        try { db().collection("users").document(uid).update("status", "frozen").await() } catch (e: Exception) { throw mapFirebaseError(e) }
        refresh()
    }

    /** Yalnızca kullanıcının KENDİ dondurduğu hesap geri açılır; admin askıya aldıysa kurallar reddeder. */
    override suspend fun unfreeze(uid: String) {
        try {
            db().collection("users").document(uid).update("status", "active", "lastActiveAt", FieldValue.serverTimestamp()).await()
        } catch (e: Exception) { throw mapFirebaseError(e) }
        refresh()
    }

    private suspend fun deleteQuery(q: Query) {
        val snap = q.get().await()
        for (chunk in snap.documents.chunked(400)) {
            val b = db().batch()
            chunk.forEach { b.delete(it.reference) }
            b.commit().await()
        }
    }

    /**
     * Geri alınamaz. Sıra: şifreyle yeniden doğrulama → bağlı veriler → profil+usernames+users (tek batch) → Auth hesabı.
     * Kısmi hata: veri adımı başarısızsa hesap girişe açık kalır ve işlem tekrarlanabilir; Auth silme başarısızsa
     * veri silinmiştir ama Auth hesabı kalır (docs/SECURITY.md'de belgelenmiştir; web ile aynı davranış).
     */
    override suspend fun deleteAccount(uid: String, password: String) {
        val u = auth().currentUser
        val mail = u?.email
        if (u == null || u.uid != uid || mail == null) throw AccountException(AccountErrorCode.NOT_SIGNED_IN)
        try { u.reauthenticate(EmailAuthProvider.getCredential(mail, password)).await() } catch (e: Exception) { throw mapFirebaseError(e) }

        val d = db()
        try {
            val msgs = d.collection("messages").whereEqualTo("recipientUid", uid).get().await()
            // İpucu kimliği = mesaj kimliği; Premium olmayan liste okuyamaz → tek tek ve hata yutarak sil.
            msgs.documents.forEach { m -> try { d.collection("message_hints").document(m.id).delete().await() } catch (ignored: Exception) { } }
            for (chunk in msgs.documents.chunked(400)) {
                val b = d.batch(); chunk.forEach { b.delete(it.reference) }; b.commit().await()
            }
            deleteQuery(d.collection("message_reactions").whereEqualTo("reactorUid", uid))
            deleteQuery(d.collection("blocked_users").whereEqualTo("ownerUid", uid))
            deleteQuery(d.collection("notifications").whereEqualTo("uid", uid))
            deleteQuery(d.collection("user_activity").whereEqualTo("uid", uid))
            val sessions = d.collection("game_sessions").whereEqualTo("ownerUid", uid).get().await()
            for (s in sessions.documents) {
                deleteQuery(d.collection("game_sessions").document(s.id).collection("answers"))
                s.reference.delete().await()
            }
            val me = d.collection("users").document(uid).get().await()
            val lower = me.getString("usernameLower")
            val fin = d.batch()
            fin.delete(d.collection("profiles").document(uid))
            if (lower != null) fin.delete(d.collection("usernames").document(lower))
            fin.delete(d.collection("users").document(uid))
            fin.commit().await()
        } catch (e: Exception) { throw mapFirebaseError(e) }

        try { u.delete().await() } catch (e: Exception) { throw mapFirebaseError(e) }
    }
}
