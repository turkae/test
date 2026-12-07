package com.shadow.app.domain.usecase

import com.shadow.app.domain.AccountRepository
import com.shadow.app.domain.NewAccount
import com.shadow.app.domain.ProfileUpdate
import com.shadow.app.domain.Validators
import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import javax.inject.Inject

private fun fail(code: AccountErrorCode): Nothing = throw AccountException(code)

private fun requireUsername(input: String) { Validators.usernameError(input)?.let { fail(it) } }

/** Yerel doğrulama + kayıt. Sunucu doğrulaması (benzersizlik, kurallar) depoda yapılır. */
class RegisterUseCase @Inject constructor(private val repo: AccountRepository) {
    suspend operator fun invoke(i: NewAccount) {
        requireUsername(i.username)
        if (!Validators.isValidEmail(i.email)) fail(AccountErrorCode.INVALID_EMAIL)
        if (!Validators.isValidPassword(i.password)) fail(AccountErrorCode.WEAK_PASSWORD)
        if (!Validators.isValidDisplayName(i.displayName)) fail(AccountErrorCode.INVALID_DISPLAY_NAME)
        repo.register(i)
    }
}

class CompleteRegistrationUseCase @Inject constructor(private val repo: AccountRepository) {
    suspend operator fun invoke(username: String, displayName: String, locale: String) {
        requireUsername(username)
        if (!Validators.isValidDisplayName(displayName)) fail(AccountErrorCode.INVALID_DISPLAY_NAME)
        repo.completeRegistration(username, displayName, locale)
    }
}

class LoginUseCase @Inject constructor(private val repo: AccountRepository) {
    suspend operator fun invoke(email: String, password: String) {
        if (!Validators.isValidEmail(email)) fail(AccountErrorCode.INVALID_EMAIL)
        if (password.isEmpty()) fail(AccountErrorCode.INVALID_CREDENTIALS)
        repo.login(email, password)
    }
}

class PasswordResetUseCase @Inject constructor(private val repo: AccountRepository) {
    suspend operator fun invoke(email: String) {
        if (!Validators.isValidEmail(email)) fail(AccountErrorCode.INVALID_EMAIL)
        repo.sendPasswordReset(email)
    }
}

class UpdateProfileUseCase @Inject constructor(private val repo: AccountRepository) {
    suspend operator fun invoke(account: Account, u: ProfileUpdate) {
        u.displayName?.let { if (!Validators.isValidDisplayName(it)) fail(AccountErrorCode.INVALID_DISPLAY_NAME) }
        u.bio?.let { if (!Validators.isValidBio(it)) fail(AccountErrorCode.INVALID_BIO) }
        u.avatarId?.let { if (!Validators.isValidAvatar(it)) fail(AccountErrorCode.INVALID_AVATAR) }
        // Premium temayı Premium olmayan kullanıcı için istemcide de erken reddet (asıl zorlama kurallardadır).
        u.themeId?.let { if (Validators.isPremiumTheme(it) && !account.premium) fail(AccountErrorCode.PREMIUM_REQUIRED) }
        repo.updateProfile(account.uid, u)
    }
}

class ChangeUsernameUseCase(
    private val repo: AccountRepository,
    private val clock: () -> Long,
) {
    @Inject constructor(repo: AccountRepository) : this(repo, { System.currentTimeMillis() })

    suspend operator fun invoke(account: Account, newUsername: String) {
        requireUsername(newUsername)
        if (Validators.normalizeUsername(newUsername) == account.usernameLower) return
        val last = account.usernameChangedAtMillis
        if (last != null && clock() - last < Validators.USERNAME_COOLDOWN_MILLIS) fail(AccountErrorCode.COOLDOWN)
        repo.changeUsername(account, newUsername.trim())
    }
}
