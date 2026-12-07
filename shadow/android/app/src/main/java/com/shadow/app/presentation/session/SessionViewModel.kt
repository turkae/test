package com.shadow.app.presentation.session

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.shadow.app.domain.AccountRepository
import com.shadow.app.domain.model.SessionState
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

/** Uygulama genelindeki oturum durumu; navigasyon koruması bu akışa göre yapılır. */
@HiltViewModel
class SessionViewModel @Inject constructor(private val repo: AccountRepository) : ViewModel() {
    val state: StateFlow<SessionState> = repo.session().stateIn(viewModelScope, SharingStarted.Eagerly, SessionState.Loading)

    fun logout() { viewModelScope.launch { try { repo.logout() } catch (ignored: Exception) { /* oturum akışı durumu belirler */ } } }
}
