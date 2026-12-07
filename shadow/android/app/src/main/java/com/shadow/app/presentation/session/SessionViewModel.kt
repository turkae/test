package com.shadow.app.presentation.session

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.shadow.app.data.telemetry.TelemetryReporter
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
class SessionViewModel @Inject constructor(private val repo: AccountRepository, private val telemetry: TelemetryReporter) : ViewModel() {
    val state: StateFlow<SessionState> = repo.session().stateIn(viewModelScope, SharingStarted.Eagerly, SessionState.Loading)

    init {
        // Aşama 11: oturum hazır olunca bir kez telemetri (istemci beyanı; yalnızca admin okur). Hata sessizdir.
        viewModelScope.launch { state.collect { st -> if (st is SessionState.Ready) telemetry.reportSession(st.account.uid) } }
    }

    fun logout() { viewModelScope.launch { try { repo.logout() } catch (ignored: Exception) { /* oturum akışı durumu belirler */ } } }
}
