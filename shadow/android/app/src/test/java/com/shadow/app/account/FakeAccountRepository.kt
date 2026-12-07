package com.shadow.app.account

import com.shadow.app.domain.AccountRepository
import com.shadow.app.domain.NewAccount
import com.shadow.app.domain.ProfileUpdate
import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.model.AccountStatus
import com.shadow.app.domain.model.PrivacySettings
import com.shadow.app.domain.model.SessionState
import com.shadow.app.domain.model.UserSettings
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow

/** Gerçek Firebase KULLANMAYAN sahte depo: yalnızca istemci mantığını (doğrulama, durum) sınar. */
class FakeAccountRepository : AccountRepository {
    val sessionState = MutableStateFlow<SessionState>(SessionState.SignedOut)
    val calls = mutableListOf<String>()
    var failWith: AccountException? = null

    private fun hit(name: String) { calls += name; failWith?.let { throw it } }

    override fun session(): Flow<SessionState> = sessionState
    override suspend fun refresh() { calls += "refresh" }
    override suspend fun register(input: NewAccount) = hit("register:${input.username}")
    override suspend fun completeRegistration(username: String, displayName: String, locale: String) = hit("complete:$username")
    override suspend fun login(email: String, password: String) = hit("login:$email")
    override suspend fun logout() = hit("logout")
    override suspend fun sendPasswordReset(email: String) = hit("reset:$email")
    override suspend fun resendVerification() = hit("resend")
    override suspend fun reloadEmailVerified(): Boolean { hit("reload"); return true }
    override suspend fun updateProfile(uid: String, update: ProfileUpdate) = hit("profile:$uid")
    override suspend fun updateSettings(uid: String, settings: UserSettings) = hit("settings:$uid")
    override suspend fun changeUsername(account: Account, newUsername: String) = hit("rename:$newUsername")
    override suspend fun freeze(uid: String) = hit("freeze:$uid")
    override suspend fun unfreeze(uid: String) = hit("unfreeze:$uid")
    override suspend fun deleteAccount(uid: String, password: String) = hit("delete:$uid")
}

fun testAccount(
    premium: Boolean = false, status: AccountStatus = AccountStatus.ACTIVE,
    usernameChangedAtMillis: Long? = null, username: String = "ali",
) = Account(
    uid = "u1", username = username, usernameLower = username.lowercase(), displayName = "Ali", bio = "", avatarId = "a01",
    themeId = "t_default", privacy = PrivacySettings(), settings = UserSettings(), status = status, locale = "tr",
    createdAtMillis = 0L, lastActiveAtMillis = 0L, usernameChangedAtMillis = usernameChangedAtMillis,
    premium = premium, emailVerified = true, email = "a@b.dev",
)
