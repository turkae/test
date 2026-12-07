package com.shadow.app.domain.usecase

import com.shadow.app.domain.BackendConfigRepository
import com.shadow.app.domain.model.BackendStatus
import javax.inject.Inject

class GetBackendStatusUseCase @Inject constructor(
    private val repository: BackendConfigRepository,
) {
    operator fun invoke(): BackendStatus = repository.status()
}
