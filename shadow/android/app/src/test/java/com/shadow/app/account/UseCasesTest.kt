package com.shadow.app.account

import com.shadow.app.domain.NewAccount
import com.shadow.app.domain.ProfileUpdate
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.usecase.ChangeUsernameUseCase
import com.shadow.app.domain.usecase.LoginUseCase
import com.shadow.app.domain.usecase.PasswordResetUseCase
import com.shadow.app.domain.usecase.RegisterUseCase
import com.shadow.app.domain.usecase.UpdateProfileUseCase
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

private suspend fun expect(code: AccountErrorCode, block: suspend () -> Unit) {
    try { block(); fail("$code bekleniyordu") } catch (e: AccountException) { assertEquals(code, e.code) }
}

class UseCasesTest {
    private val ok = NewAccount("a@b.dev", "Sifre12345", "ali_01", "Ali", "tr")

    @Test fun `kayit gecerli girdide depoya gider`() = runTest {
        val repo = FakeAccountRepository(); RegisterUseCase(repo)(ok)
        assertEquals(listOf("register:ali_01"), repo.calls)
    }

    @Test fun `kayit yerel dogrulamada depoya HIC gitmez`() = runTest {
        val repo = FakeAccountRepository(); val uc = RegisterUseCase(repo)
        expect(AccountErrorCode.USERNAME_RESERVED) { uc(ok.copy(username = "admin")) }
        expect(AccountErrorCode.USERNAME_FORMAT) { uc(ok.copy(username = "a b")) }
        expect(AccountErrorCode.INVALID_EMAIL) { uc(ok.copy(email = "x")) }
        expect(AccountErrorCode.WEAK_PASSWORD) { uc(ok.copy(password = "kisa")) }
        expect(AccountErrorCode.INVALID_DISPLAY_NAME) { uc(ok.copy(displayName = " ")) }
        assertTrue(repo.calls.isEmpty())
    }

    @Test fun `depo hatasi (kullanici adi alinmis) aynen yansir`() = runTest {
        val repo = FakeAccountRepository().apply { failWith = AccountException(AccountErrorCode.USERNAME_TAKEN) }
        expect(AccountErrorCode.USERNAME_TAKEN) { RegisterUseCase(repo)(ok) }
    }

    @Test fun `giris ve sifre sifirlama dogrulamasi`() = runTest {
        val repo = FakeAccountRepository()
        expect(AccountErrorCode.INVALID_EMAIL) { LoginUseCase(repo)("x", "p") }
        expect(AccountErrorCode.INVALID_CREDENTIALS) { LoginUseCase(repo)("a@b.dev", "") }
        expect(AccountErrorCode.INVALID_EMAIL) { PasswordResetUseCase(repo)("x") }
        assertTrue(repo.calls.isEmpty())
        LoginUseCase(repo)("a@b.dev", "p"); PasswordResetUseCase(repo)("a@b.dev")
        assertEquals(listOf("login:a@b.dev", "reset:a@b.dev"), repo.calls)
    }

    @Test fun `profil guncelleme dogrulamasi ve premium tema istemci tarafinda engellenir`() = runTest {
        val repo = FakeAccountRepository(); val uc = UpdateProfileUseCase(repo)
        expect(AccountErrorCode.INVALID_BIO) { uc(testAccount(), ProfileUpdate(bio = "x".repeat(161))) }
        expect(AccountErrorCode.INVALID_AVATAR) { uc(testAccount(), ProfileUpdate(avatarId = "zzz")) }
        expect(AccountErrorCode.PREMIUM_REQUIRED) { uc(testAccount(premium = false), ProfileUpdate(themeId = "p_aurora")) }
        assertTrue(repo.calls.isEmpty())
        uc(testAccount(premium = false), ProfileUpdate(themeId = "t_rose"))
        uc(testAccount(premium = true), ProfileUpdate(themeId = "p_aurora"))
        assertEquals(listOf("profile:u1", "profile:u1"), repo.calls)
    }

    @Test fun `kullanici adi degisimi 7 gun bekleme ve ayni ad`() = runTest {
        val now = 10L * 24 * 3600 * 1000
        val repo = FakeAccountRepository(); val uc = ChangeUsernameUseCase(repo) { now }
        expect(AccountErrorCode.COOLDOWN) { uc(testAccount(usernameChangedAtMillis = now - 3L * 24 * 3600 * 1000), "yeni_ad") }
        expect(AccountErrorCode.USERNAME_RESERVED) { uc(testAccount(), "admin") }
        assertTrue(repo.calls.isEmpty())
        uc(testAccount(username = "ali"), "ALI")                                   // aynı ad → işlem yok
        assertTrue(repo.calls.isEmpty())
        uc(testAccount(usernameChangedAtMillis = now - 8L * 24 * 3600 * 1000), " Yeni_Ad ")
        assertEquals(listOf("rename:Yeni_Ad"), repo.calls)
    }
}
