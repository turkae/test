package com.shadow.app.domain

import com.shadow.app.domain.model.BackendStatus

interface BackendConfigRepository {
    fun status(): BackendStatus
}
