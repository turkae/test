package com.shadow.app.domain

import com.shadow.app.domain.model.BackendStatus
import com.shadow.app.domain.usecase.GetBackendStatusUseCase
import org.junit.Assert.assertEquals
import org.junit.Test

class GetBackendStatusUseCaseTest {
    private fun repo(status: BackendStatus) = object : BackendConfigRepository {
        override fun status() = status
    }

    @Test
    fun `yapilandirma yoksa NOT_CONFIGURED doner`() {
        assertEquals(BackendStatus.NOT_CONFIGURED, GetBackendStatusUseCase(repo(BackendStatus.NOT_CONFIGURED))())
    }

    @Test
    fun `yapilandirma varsa CONFIGURED doner`() {
        assertEquals(BackendStatus.CONFIGURED, GetBackendStatusUseCase(repo(BackendStatus.CONFIGURED))())
    }
}
