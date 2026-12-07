package com.shadow.app.presentation

import com.shadow.app.domain.BackendConfigRepository
import com.shadow.app.domain.model.BackendStatus
import com.shadow.app.domain.usecase.GetBackendStatusUseCase
import com.shadow.app.presentation.home.HomeViewModel
import org.junit.Assert.assertEquals
import org.junit.Test

class HomeViewModelTest {
    @Test
    fun `durum use case sonucunu yansitir`() {
        val repo = object : BackendConfigRepository { override fun status() = BackendStatus.NOT_CONFIGURED }
        assertEquals(BackendStatus.NOT_CONFIGURED, HomeViewModel(GetBackendStatusUseCase(repo)).uiState.backend)
    }
}
