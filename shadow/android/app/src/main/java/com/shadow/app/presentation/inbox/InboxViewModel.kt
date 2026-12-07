package com.shadow.app.presentation.inbox

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.shadow.app.domain.MessageRepository
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.InboxMessage
import com.shadow.app.domain.model.ReportReason
import com.shadow.app.domain.usecase.ReplyUseCase
import com.shadow.app.domain.usecase.ReportUseCase
import com.shadow.app.presentation.auth.toCode
import com.shadow.app.presentation.profile.ActionDone
import com.shadow.app.presentation.profile.ActionState
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.launch
import javax.inject.Inject

data class InboxUiState(val messages: List<InboxMessage> = emptyList(), val loaded: Boolean = false, val error: AccountErrorCode? = null)

/** Gelen kutusu ve mesaj eylemleri. Gönderen oturum kimliği bu katmana HİÇ ulaşmaz (InboxMessage'ta alan yok). */
@HiltViewModel
class InboxViewModel @Inject constructor(
    private val repo: MessageRepository,
    private val replyUseCase: ReplyUseCase,
    private val reportUseCase: ReportUseCase,
) : ViewModel() {
    private val _state = MutableStateFlow(InboxUiState())
    val state: StateFlow<InboxUiState> = _state.asStateFlow()
    private val _action = MutableStateFlow(ActionState())
    val action: StateFlow<ActionState> = _action.asStateFlow()

    private var job: Job? = null
    private var currentUid: String? = null
    private val readTried = mutableSetOf<String>()

    /** Aynı kullanıcı için tekrar çağrılırsa dinlemeyi yeniden başlatmaz. */
    fun start(uid: String) {
        if (uid == currentUid && job?.isActive == true) return
        currentUid = uid
        job?.cancel()
        _state.value = InboxUiState()
        job = viewModelScope.launch {
            repo.inbox(uid)
                .catch { e -> _state.value = InboxUiState(loaded = true, error = e.toCode()) }
                .collect { list -> _state.value = InboxUiState(messages = list, loaded = true) }
        }
    }

    fun clearAction() { _action.value = ActionState() }

    /** Açılan mesajı okundu yapar; her mesaj için yalnızca BİR kez denenir (kurallar da tek yazıma izin verir). */
    fun markRead(id: String) {
        if (!readTried.add(id)) return
        viewModelScope.launch {
            try { repo.markRead(id) } catch (e: CancellationException) { throw e } catch (e: Exception) { /* sessiz: okundu işareti kritik değil */ }
        }
    }

    private fun run(done: ActionDone?, block: suspend () -> Unit) {
        if (_action.value.busy) return
        _action.value = ActionState(busy = true)
        viewModelScope.launch {
            try { block(); _action.value = ActionState(done = done) }
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { _action.value = ActionState(error = e.toCode()) }
        }
    }

    fun reply(id: String, text: String) = run(ActionDone.SAVED) { replyUseCase(id, text) }
    fun favorite(id: String, value: Boolean) = run(null) { repo.setFavorite(id, value) }
    fun archive(id: String, value: Boolean) = run(null) { repo.setArchived(id, value) }
    fun delete(id: String) = run(ActionDone.DELETED) { repo.delete(id) }
    fun block(ownerUid: String, id: String) = run(null) { repo.block(ownerUid, id) }
    fun unblock(ownerUid: String, id: String) = run(null) { repo.unblock(ownerUid, id) }
    fun report(reporterUid: String, id: String, reason: ReportReason, note: String) =
        run(ActionDone.REPORTED) { reportUseCase(reporterUid, id, reason, note) }
}
