package com.shadow.app.domain

import com.shadow.app.domain.model.AccountErrorCode

/**
 * İstemci tarafı doğrulama; shadow/web/src/shared/domain/validators.ts ile AYNI kurallar.
 * Sunucu tarafında firestore.rules aynı kısıtları zorlar: buradaki kontroller güvenlik sınırı DEĞİL, erken geri bildirimdir.
 */
object Validators {
    val RESERVED_USERNAMES: Set<String> = setOf(
        "admin", "administrator", "root", "shadow", "support", "help", "api", "app", "login", "signup", "register",
        "settings", "privacy", "terms", "about", "null", "undefined", "moderator", "system", "staff", "official",
    )
    const val DISPLAY_NAME_MAX = 40
    const val BIO_MAX = 160
    const val USERNAME_COOLDOWN_MILLIS = 7L * 24 * 3600 * 1000
    val AVATAR_IDS: List<String> = (1..24).map { "a" + it.toString().padStart(2, '0') }
    private val USERNAME_RE = Regex("^[a-z0-9_]{3,20}$")
    private val AVATAR_RE = Regex("^a[0-9]{2}$")
    private val EMAIL_RE = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$")

    fun normalizeUsername(input: String): String = input.trim().lowercase()

    /** Geçerliyse null, değilse ilgili hata kodu. */
    fun usernameError(input: String): AccountErrorCode? {
        val n = normalizeUsername(input)
        return when {
            n.isEmpty() -> AccountErrorCode.USERNAME_EMPTY
            !USERNAME_RE.matches(n) -> AccountErrorCode.USERNAME_FORMAT
            n in RESERVED_USERNAMES -> AccountErrorCode.USERNAME_RESERVED
            else -> null
        }
    }

    fun isValidEmail(v: String) = EMAIL_RE.matches(v.trim())
    fun isValidPassword(v: String) = v.length in 8..128
    fun isValidDisplayName(v: String) = v.trim().isNotEmpty() && v.length <= DISPLAY_NAME_MAX
    fun isValidBio(v: String) = v.length <= BIO_MAX
    fun isValidAvatar(v: String) = AVATAR_RE.matches(v)

    /** `t_*` ücretsiz, `p_*` Premium tema. */
    fun isPremiumTheme(id: String) = id.startsWith("p_")
}

data class ThemeDef(val id: String, val labelTr: String, val labelEn: String, val premium: Boolean, val accent: Long)

object Themes {
    val ALL = listOf(
        ThemeDef("t_default", "Gölge", "Shadow", false, 0xFFB24BFF),
        ThemeDef("t_midnight", "Gece Yarısı", "Midnight", false, 0xFF6D5CFF),
        ThemeDef("t_rose", "Pembe Sis", "Rose Mist", false, 0xFFFF7AC8),
        ThemeDef("p_aurora", "Aurora", "Aurora", true, 0xFF5CF2B0),
        ThemeDef("p_ember", "Kor", "Ember", true, 0xFFFF8A4C),
        ThemeDef("p_ice", "Buz", "Ice", true, 0xFF6FD8FF),
    )
}
