package com.shadow.app.presentation.visitors

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.VisitStats
import com.shadow.app.domain.model.VisitStatsResult
import com.shadow.app.domain.usecase.ClearVisitsUseCase
import com.shadow.app.domain.usecase.LoadVisitStatsUseCase
import com.shadow.app.presentation.auth.toCode
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class VisitorsUiState(
    val loading: Boolean = true,
    val stats: VisitStats? = null,
    val truncated: Boolean = false,
    /** Premium kilidi: true ise istatistik GÖSTERİLMEZ (kurallar sorguyu reddetti). */
    val locked: Boolean = false,
    val error: AccountErrorCode? = null,
    val clearedCount: Int? = null,
)

/** "Kim baktı?": kimlik göstermez; yalnızca kendi profilinin kaba, doğrulanmamış (istemci beyanı) istatistikleri. */
@HiltViewModel
class VisitorsViewModel @Inject constructor(
    private val loadStats: LoadVisitStatsUseCase,
    private val clearVisits: ClearVisitsUseCase,
) : ViewModel() {
    private val _state = MutableStateFlow(VisitorsUiState())
    val state: StateFlow<VisitorsUiState> = _state.asStateFlow()

    fun load(uid: String) {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            try {
                when (val r = loadStats(uid)) {
                    is VisitStatsResult.Locked -> _state.update { VisitorsUiState(loading = false, locked = true) }
                    is VisitStatsResult.Ok -> _state.update { VisitorsUiState(loading = false, stats = r.stats, truncated = r.truncated, clearedCount = it.clearedCount) }
                }
            } catch (e: CancellationException) { throw e
            } catch (e: Exception) { _state.update { VisitorsUiState(loading = false, error = e.toCode()) } }
        }
    }

    fun clear(uid: String) {
        viewModelScope.launch {
            try {
                val n = clearVisits(uid)
                _state.update { it.copy(clearedCount = n) }
                load(uid)
            } catch (e: CancellationException) { throw e
            } catch (e: Exception) { _state.update { it.copy(error = e.toCode()) } }
        }
    }
}
