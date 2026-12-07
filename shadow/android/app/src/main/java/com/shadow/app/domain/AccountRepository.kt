package com.shadow.app.domain

import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.PrivacySettings
import com.shadow.app.domain.model.SessionState
import com.shadow.app.domain.model.UserSettings
import kotlinx.coroutines.flow.Flow

data class NewAccount(val email: String, val password: String, val username: String, val displayName: String, val locale: String)
data class ProfileUpdate(
    val displayName: String? = null, val bio: String? = null, val avatarId: String? = null,
    val themeId: String? = null, val privacy: PrivacySettings? = null,
    val prompt: String? = null,
)

/**
 * Hesap işlemleri. Tüm hatalar [com.shadow.app.domain.model.AccountException] olarak fırlatılır.
 * Yetkilendirme ve benzersizlik sunucuda (firestore.rules) zorlanır; bu arayüz yalnızca istemci sözleşmesidir.
 */
interface AccountRepository {
    /** Oturum durumu akışı (Auth durumu + hesap belgeleri). */
    fun session(): Flow<SessionState>
    suspend fun refresh()

    suspend fun register(input: NewAccount)
    suspend fun completeRegistration(username: String, displayName: String, locale: String)
    suspend fun login(email: String, password: String)
    suspend fun logout()
    suspend fun sendPasswordReset(email: String)
    suspend fun resendVerification()
    suspend fun reloadEmailVerified(): Boolean

    suspend fun updateProfile(uid: String, update: ProfileUpdate)
    suspend fun updateSettings(uid: String, settings: UserSettings)
    suspend fun changeUsername(account: Account, newUsername: String)
    suspend fun freeze(uid: String)
    suspend fun unfreeze(uid: String)
    suspend fun deleteAccount(uid: String, password: String)
}
