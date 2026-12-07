package com.shadow.app.domain

import com.shadow.app.domain.model.AppNotification
import kotlinx.coroutines.flow.Flow

/** Uygulama içi bildirimler (`notifications`): yalnızca admin oluşturur; sahip okur, `read` işaretler ve siler (kurallar). */
interface NotificationRepository {
    fun notifications(uid: String): Flow<List<AppNotification>>
    suspend fun markRead(id: String)
    suspend fun delete(id: String)
}
