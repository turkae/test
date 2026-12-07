package com.shadow.app.presentation.notifications

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.shadow.app.domain.NotificationRepository
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AppNotification
import com.shadow.app.domain.model.unreadCount
import com.shadow.app.presentation.auth.toCode
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class NotificationsUiState(
    val items: List<AppNotification> = emptyList(),
    val loaded: Boolean = false,
    /** Kullanıcı "sistem bildirimleri"ni kapattıysa dinleme hiç başlatılmaz (veri okunmaz). */
    val disabled: Boolean = false,
    val error: AccountErrorCode? = null,
) { val unread: Int get() = unreadCount(items) }

@HiltViewModel
class NotificationsViewModel @Inject constructor(private val repo: NotificationRepository) : ViewModel() {
    private val _state = MutableStateFlow(NotificationsUiState())
    val state: StateFlow<NotificationsUiState> = _state.asStateFlow()
    private var watch: Job? = null

    fun start(uid: String, enabled: Boolean) {
        watch?.cancel()
        if (!enabled) { _state.value = NotificationsUiState(loaded = true, disabled = true); return }
        _state.update { it.copy(disabled = false, error = null) }
        watch = viewModelScope.launch {
            repo.notifications(uid).catch { e -> _state.update { it.copy(loaded = true, error = e.toCode()) } }
                .collect { l -> _state.update { it.copy(items = l, loaded = true, error = null) } }
        }
    }

    private fun run(block: suspend () -> Unit) {
        viewModelScope.launch {
            try { block() } catch (e: CancellationException) { throw e } catch (e: Exception) { _state.update { it.copy(error = e.toCode()) } }
        }
    }
    fun markRead(id: String) = run { repo.markRead(id) }
    fun markAllRead() = run { _state.value.items.filter { !it.read }.forEach { repo.markRead(it.id) } }
    fun delete(id: String) = run { repo.delete(id) }
}
