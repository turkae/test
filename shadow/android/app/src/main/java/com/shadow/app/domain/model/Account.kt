package com.shadow.app.domain.model

enum class AccountStatus { ACTIVE, FROZEN, SUSPENDED, BANNED, DELETED;
    companion object { fun parse(v: String?): AccountStatus = entries.firstOrNull { it.name.equals(v, ignoreCase = true) } ?: ACTIVE }
}

data class UserSettings(
    val notifyMessages: Boolean = true,
    val notifyGames: Boolean = true,
    val notifySystem: Boolean = true,
    val showAsVisitor: Boolean = false,
)

data class PrivacySettings(
    val acceptingMessages: Boolean = true,
    val trackVisits: Boolean = true,
    val allowReactions: Boolean = true,
)

/**
 * Kullanıcıya gösterilen birleşik hesap görünümü (users + profiles + premium_entitlements).
 * [premium] YALNIZCA OKUNUR gösterimdir; istemci Premium durumunu değiştiremez (kurallar reddeder).
 */
data class Account(
    val uid: String,
    val username: String,
    val usernameLower: String,
    val displayName: String,
    val bio: String,
    val avatarId: String,
    val themeId: String,
    val privacy: PrivacySettings,
    val settings: UserSettings,
    val status: AccountStatus,
    val locale: String,
    val createdAtMillis: Long?,
    val lastActiveAtMillis: Long?,
    val usernameChangedAtMillis: Long?,
    val premium: Boolean,
    val emailVerified: Boolean,
    val email: String?,
    /** Premium kaynağı (entitlement / geliştirme modu / yok). */
    val premiumSource: PremiumSource = PremiumSource.NONE,
    /** Soru kartı metni (≤80). Boşsa varsayılan metin gösterilir. */
    val prompt: String = "",
)

/** Oturum durumu. Gerçek Firebase yokken NotConfigured; sahte "bağlı" durumu yoktur. */
sealed interface SessionState {
    data object Loading : SessionState
    data object NotConfigured : SessionState
    data object SignedOut : SessionState
    /** Auth hesabı var ama users belgesi yok (kayıt yarıda kalmış). */
    data class NeedsProfile(val uid: String) : SessionState
    data class Ready(val account: Account) : SessionState
}

enum class AccountErrorCode {
    INVALID_EMAIL, WEAK_PASSWORD, EMAIL_IN_USE, USERNAME_TAKEN, USERNAME_EMPTY, USERNAME_FORMAT, USERNAME_RESERVED,
    INVALID_DISPLAY_NAME, INVALID_BIO, INVALID_AVATAR, INVALID_CREDENTIALS, TOO_MANY_REQUESTS, NETWORK,
    REQUIRES_RECENT_LOGIN, COOLDOWN, PREMIUM_REQUIRED, NOT_SIGNED_IN, NOT_CONFIGURED, PERMISSION, CONSENT_REQUIRED,
    INVALID_REPLY, INVALID_REPORT, ALREADY_REPORTED, MESSAGE_NOT_FOUND, UNKNOWN,
}

class AccountException(val code: AccountErrorCode, cause: Throwable? = null) : Exception(code.name, cause)
