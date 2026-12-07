package com.shadow.app.presentation.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.shadow.app.domain.NewAccount
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.usecase.CompleteRegistrationUseCase
import com.shadow.app.domain.usecase.LoginUseCase
import com.shadow.app.domain.usecase.PasswordResetUseCase
import com.shadow.app.domain.usecase.RegisterUseCase
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

internal fun Throwable.toCode(): AccountErrorCode = (this as? AccountException)?.code ?: AccountErrorCode.UNKNOWN

data class LoginUiState(val email: String = "", val password: String = "", val busy: Boolean = false, val error: AccountErrorCode? = null)

@HiltViewModel
class LoginViewModel @Inject constructor(private val login: LoginUseCase) : ViewModel() {
    private val _state = MutableStateFlow(LoginUiState())
    val state: StateFlow<LoginUiState> = _state.asStateFlow()

    fun onEmail(v: String) = _state.update { it.copy(email = v) }
    fun onPassword(v: String) = _state.update { it.copy(password = v) }

    fun submit() {
        val s = _state.value
        if (s.busy) return
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            try { login(s.email, s.password); _state.update { it.copy(busy = false) } }   // başarıda oturum akışı ekranı değiştirir
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { _state.update { it.copy(busy = false, error = e.toCode()) } }
        }
    }
}

data class RegisterUiState(
    val username: String = "", val displayName: String = "", val email: String = "", val password: String = "",
    val consent: Boolean = false, val busy: Boolean = false, val error: AccountErrorCode? = null,
)

@HiltViewModel
class RegisterViewModel @Inject constructor(private val register: RegisterUseCase) : ViewModel() {
    private val _state = MutableStateFlow(RegisterUiState())
    val state: StateFlow<RegisterUiState> = _state.asStateFlow()
    var locale: String = "tr"

    fun onUsername(v: String) = _state.update { it.copy(username = v) }
    fun onDisplayName(v: String) = _state.update { it.copy(displayName = v) }
    fun onEmail(v: String) = _state.update { it.copy(email = v) }
    fun onPassword(v: String) = _state.update { it.copy(password = v) }
    fun onConsent(v: Boolean) = _state.update { it.copy(consent = v) }

    fun submit() {
        val s = _state.value
        if (s.busy) return
        if (!s.consent) { _state.update { it.copy(error = AccountErrorCode.CONSENT_REQUIRED) }; return }
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            try { register(NewAccount(s.email, s.password, s.username, s.displayName, locale)); _state.update { it.copy(busy = false) } }
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { _state.update { it.copy(busy = false, error = e.toCode()) } }
        }
    }
}

data class ForgotUiState(val email: String = "", val busy: Boolean = false, val sent: Boolean = false, val error: AccountErrorCode? = null)

@HiltViewModel
class ForgotViewModel @Inject constructor(private val reset: PasswordResetUseCase) : ViewModel() {
    private val _state = MutableStateFlow(ForgotUiState())
    val state: StateFlow<ForgotUiState> = _state.asStateFlow()

    fun onEmail(v: String) = _state.update { it.copy(email = v, sent = false) }

    fun submit() {
        val s = _state.value
        if (s.busy) return
        _state.update { it.copy(busy = true, error = null, sent = false) }
        viewModelScope.launch {
            try { reset(s.email); _state.update { it.copy(busy = false, sent = true) } }   // her zaman nötr mesaj
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { _state.update { it.copy(busy = false, error = e.toCode()) } }
        }
    }
}

data class CompleteUiState(val username: String = "", val displayName: String = "", val busy: Boolean = false, val error: AccountErrorCode? = null)

@HiltViewModel
class CompleteRegistrationViewModel @Inject constructor(private val complete: CompleteRegistrationUseCase) : ViewModel() {
    private val _state = MutableStateFlow(CompleteUiState())
    val state: StateFlow<CompleteUiState> = _state.asStateFlow()
    var locale: String = "tr"

    fun onUsername(v: String) = _state.update { it.copy(username = v) }
    fun onDisplayName(v: String) = _state.update { it.copy(displayName = v) }

    fun submit() {
        val s = _state.value
        if (s.busy) return
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            try { complete(s.username, s.displayName, locale); _state.update { it.copy(busy = false) } }
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { _state.update { it.copy(busy = false, error = e.toCode()) } }
        }
    }
}
