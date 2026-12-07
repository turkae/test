package com.shadow.app.presentation.home

import androidx.lifecycle.ViewModel
import com.shadow.app.domain.model.BackendStatus
import com.shadow.app.domain.usecase.GetBackendStatusUseCase
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject

data class HomeUiState(val backend: BackendStatus)

@HiltViewModel
class HomeViewModel @Inject constructor(
    getBackendStatus: GetBackendStatusUseCase,
) : ViewModel() {
    val uiState: HomeUiState = HomeUiState(backend = getBackendStatus())
}
