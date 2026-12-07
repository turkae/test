package com.shadow.app.presentation.games

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.shadow.app.domain.GameRepository
import com.shadow.app.domain.games.CatalogDoc
import com.shadow.app.domain.games.GameAnswer
import com.shadow.app.domain.games.GameCatalog
import com.shadow.app.domain.games.GameSession
import com.shadow.app.domain.games.PackLoad
import com.shadow.app.domain.games.ShowcaseItem
import com.shadow.app.domain.games.normalizePrompt
import com.shadow.app.domain.model.AccountErrorCode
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

data class GamesUiState(
    val loading: Boolean = true,
    val docs: List<CatalogDoc> = emptyList(),
    val sessions: List<GameSession> = emptyList(),
    val error: AccountErrorCode? = null,
    /** Başlatma ekranı için paket soruları; null = yüklenmedi, packLocked = Premium değil. */
    val packQuestions: List<String>? = null,
    val packLocked: Boolean = false,
    val created: GameSession? = null,
    val busy: Boolean = false,
    /** İlk oturum listesi geldi mi (silinmiş/olmayan oyunu "yükleniyor"da bırakmamak için). */
    val sessionsLoaded: Boolean = false,
    val packLoading: Boolean = false,
)

/** Vitrin kilidi, kullanıcının Premium durumuna göre saf fonksiyonla hesaplanır; gerçek erişim kontrolü kurallardadır. */
fun showcaseFor(state: GamesUiState, premium: Boolean): List<ShowcaseItem> = GameCatalog.mergeShowcase(state.docs, premium)

@HiltViewModel
class GamesViewModel @Inject constructor(private val repo: GameRepository) : ViewModel() {
    private val _state = MutableStateFlow(GamesUiState())
    val state: StateFlow<GamesUiState> = _state.asStateFlow()
    private var watch: Job? = null

    fun start(uid: String) {
        watch?.cancel()
        _state.update { it.copy(loading = true, error = null, sessionsLoaded = false) }
        viewModelScope.launch {
            try {
                val docs = repo.catalog()
                _state.update { it.copy(loading = false, docs = docs) }
            } catch (e: CancellationException) { throw e
            } catch (e: Exception) { _state.update { it.copy(loading = false, error = e.toCode()) } }   // vitrin yine yerleşik içerikle gösterilir
        }
        watch = viewModelScope.launch {
            repo.sessions(uid).catch { e -> _state.update { it.copy(sessionsLoaded = true, error = e.toCode()) } }.collect { l -> _state.update { it.copy(sessions = l, sessionsLoaded = true) } }
        }
    }

    fun loadPack(slug: String) {
        _state.update { it.copy(packQuestions = null, packLocked = false, packLoading = true) }
        viewModelScope.launch {
            try {
                when (val r = repo.packQuestions(slug)) {
                    is PackLoad.Questions -> _state.update { it.copy(packQuestions = r.items, packLoading = false) }
                    PackLoad.Locked -> _state.update { it.copy(packLocked = true, packLoading = false) }
                }
            } catch (e: CancellationException) { throw e
            } catch (e: Exception) { _state.update { it.copy(error = e.toCode(), packLoading = false) } }
        }
    }

    fun create(uid: String, gameId: String, promptInput: String) {
        val prompt = normalizePrompt(promptInput).getOrElse { _state.update { s -> s.copy(error = AccountErrorCode.INVALID_REPLY) }; return }
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            try {
                val s = repo.createSession(uid, gameId, prompt)
                _state.update { it.copy(busy = false, created = s) }
            } catch (e: CancellationException) { throw e
            } catch (e: Exception) { _state.update { it.copy(busy = false, error = e.toCode()) } }
        }
    }

    fun consumeCreated() = _state.update { it.copy(created = null, packQuestions = null, packLocked = false) }
}

data class GameDetailUiState(
    val answers: List<GameAnswer> = emptyList(),
    val error: AccountErrorCode? = null,
    val done: Boolean = false,
)

@HiltViewModel
class GameDetailViewModel @Inject constructor(private val repo: GameRepository) : ViewModel() {
    private val _state = MutableStateFlow(GameDetailUiState())
    val state: StateFlow<GameDetailUiState> = _state.asStateFlow()
    private var watch: Job? = null

    fun observe(sessionId: String) {
        watch?.cancel()
        watch = viewModelScope.launch {
            repo.answers(sessionId).catch { e -> _state.update { it.copy(error = e.toCode()) } }.collect { l -> _state.update { it.copy(answers = l) } }
        }
    }

    private fun run(block: suspend () -> Unit, after: () -> Unit = {}) {
        viewModelScope.launch {
            try { block(); after() } catch (e: CancellationException) { throw e } catch (e: Exception) { _state.update { it.copy(error = e.toCode()) } }
        }
    }

    fun close(id: String) = run({ repo.closeSession(id) })
    fun deleteSession(id: String) = run({ repo.deleteSession(id) }, { _state.update { it.copy(done = true) } })
    fun deleteAnswer(sessionId: String, answerId: String) = run({ repo.deleteAnswer(sessionId, answerId) })
}
