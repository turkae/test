package com.shadow.app.presentation.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.shadow.app.domain.AccountRepository
import com.shadow.app.domain.ProfileUpdate
import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.UserSettings
import com.shadow.app.domain.usecase.ChangeUsernameUseCase
import com.shadow.app.domain.usecase.UpdateProfileUseCase
import com.shadow.app.presentation.auth.toCode
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class ActionDone { SAVED, VERIFY_SENT, VERIFIED, NOT_VERIFIED_YET, DELETED, REPORTED }

data class ActionState(val busy: Boolean = false, val error: AccountErrorCode? = null, val done: ActionDone? = null)

/** Profil ve ayarlar ekranlarının hesap işlemleri. Sonuç oturum akışından (Firestore) yansır. */
@HiltViewModel
class AccountActionsViewModel @Inject constructor(
    private val repo: AccountRepository,
    private val updateProfile: UpdateProfileUseCase,
    private val changeUsername: ChangeUsernameUseCase,
) : ViewModel() {
    private val _state = MutableStateFlow(ActionState())
    val state: StateFlow<ActionState> = _state.asStateFlow()

    fun clear() { _state.value = ActionState() }

    private fun run(done: ActionDone?, block: suspend () -> ActionDone?) {
        if (_state.value.busy) return
        _state.value = ActionState(busy = true)
        viewModelScope.launch {
            try { _state.value = ActionState(done = block() ?: done) }
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { _state.value = ActionState(error = e.toCode()) }
        }
    }

    fun saveProfile(a: Account, u: ProfileUpdate) = run(ActionDone.SAVED) { updateProfile(a, u); null }
    fun saveSettings(a: Account, s: UserSettings) = run(ActionDone.SAVED) { repo.updateSettings(a.uid, s); null }
    fun renameUsername(a: Account, name: String) = run(ActionDone.SAVED) { changeUsername(a, name); null }
    fun freeze(a: Account) = run(null) { repo.freeze(a.uid); null }
    fun unfreeze(a: Account) = run(null) { repo.unfreeze(a.uid); null }
    fun delete(a: Account, password: String) = run(null) { repo.deleteAccount(a.uid, password); null }
    fun resendVerification() = run(ActionDone.VERIFY_SENT) { repo.resendVerification(); null }
    fun checkVerified() = run(null) { if (repo.reloadEmailVerified()) ActionDone.VERIFIED else ActionDone.NOT_VERIFIED_YET }
}
