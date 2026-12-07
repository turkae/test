package com.shadow.app.account

import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.model.SessionState
import com.shadow.app.domain.usecase.ChangeUsernameUseCase
import com.shadow.app.domain.usecase.LoginUseCase
import com.shadow.app.domain.usecase.PasswordResetUseCase
import com.shadow.app.domain.usecase.RegisterUseCase
import com.shadow.app.domain.usecase.UpdateProfileUseCase
import com.shadow.app.presentation.auth.ForgotViewModel
import com.shadow.app.presentation.auth.LoginViewModel
import com.shadow.app.presentation.auth.RegisterViewModel
import com.shadow.app.presentation.profile.AccountActionsViewModel
import com.shadow.app.presentation.profile.ActionDone
import com.shadow.app.presentation.session.SessionViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ViewModelsTest {
    @Before fun setUp() { Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun tearDown() { Dispatchers.resetMain() }

    @Test fun `giris basarisiz olursa hata kodu gosterilir ve mesgul durumu kalkar`() {
        val repo = FakeAccountRepository().apply { failWith = AccountException(AccountErrorCode.INVALID_CREDENTIALS) }
        val vm = LoginViewModel(LoginUseCase(repo))
        vm.onEmail("a@b.dev"); vm.onPassword("yanlis"); vm.submit()
        assertEquals(AccountErrorCode.INVALID_CREDENTIALS, vm.state.value.error)
        assertFalse(vm.state.value.busy)
    }

    @Test fun `giris basarili olursa hata yok`() {
        val repo = FakeAccountRepository(); val vm = LoginViewModel(LoginUseCase(repo))
        vm.onEmail("a@b.dev"); vm.onPassword("p"); vm.submit()
        assertNull(vm.state.value.error); assertEquals(listOf("login:a@b.dev"), repo.calls)
    }

    @Test fun `riza olmadan kayit depoya gitmez`() {
        val repo = FakeAccountRepository(); val vm = RegisterViewModel(RegisterUseCase(repo))
        vm.onUsername("ali_01"); vm.onDisplayName("Ali"); vm.onEmail("a@b.dev"); vm.onPassword("Sifre12345")
        vm.submit()
        assertEquals(AccountErrorCode.CONSENT_REQUIRED, vm.state.value.error); assertTrue(repo.calls.isEmpty())
        vm.onConsent(true); vm.submit()
        assertNull(vm.state.value.error); assertEquals(listOf("register:ali_01"), repo.calls)
    }

    @Test fun `kayitta alinmis kullanici adi hatasi gorunur kalir`() {
        val repo = FakeAccountRepository().apply { failWith = AccountException(AccountErrorCode.USERNAME_TAKEN) }
        val vm = RegisterViewModel(RegisterUseCase(repo))
        vm.onUsername("ali_01"); vm.onDisplayName("Ali"); vm.onEmail("a@b.dev"); vm.onPassword("Sifre12345"); vm.onConsent(true); vm.submit()
        assertEquals(AccountErrorCode.USERNAME_TAKEN, vm.state.value.error)
    }

    @Test fun `sifre sifirlama her zaman notr basari gosterir`() {
        val repo = FakeAccountRepository(); val vm = ForgotViewModel(PasswordResetUseCase(repo))
        vm.onEmail("olmayan@yok.dev"); vm.submit()
        assertTrue(vm.state.value.sent); assertNull(vm.state.value.error)
    }

    @Test fun `oturum akisi depodan gelir ve cikis cagrilir`() {
        val repo = FakeAccountRepository(); val vm = SessionViewModel(repo, com.shadow.app.data.telemetry.TelemetryReporter())
        assertEquals(SessionState.SignedOut, vm.state.value)
        repo.sessionState.value = SessionState.Ready(testAccount())
        assertTrue(vm.state.value is SessionState.Ready)
        vm.logout(); assertEquals(listOf("logout"), repo.calls)
    }

    @Test fun `hesap islemleri sonucu ve hatayi yansitir`() {
        val repo = FakeAccountRepository()
        val vm = AccountActionsViewModel(repo, UpdateProfileUseCase(repo), ChangeUsernameUseCase(repo) { 0L })
        vm.renameUsername(testAccount(), "yeni_ad")
        assertEquals(ActionDone.SAVED, vm.state.value.done)
        repo.failWith = AccountException(AccountErrorCode.REQUIRES_RECENT_LOGIN)
        vm.delete(testAccount(), "p")
        assertEquals(AccountErrorCode.REQUIRES_RECENT_LOGIN, vm.state.value.error)
        repo.failWith = null
        vm.freeze(testAccount()); vm.unfreeze(testAccount())
        assertTrue(repo.calls.containsAll(listOf("rename:yeni_ad", "delete:u1", "freeze:u1", "unfreeze:u1")))
    }
}
