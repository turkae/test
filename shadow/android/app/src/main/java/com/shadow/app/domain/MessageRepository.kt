package com.shadow.app.domain

import com.shadow.app.domain.model.HintsLoad
import com.shadow.app.domain.model.InboxMessage
import com.shadow.app.domain.model.ReportReason
import kotlinx.coroutines.flow.Flow

/** Alıcının gelen kutusu. Hatalar [com.shadow.app.domain.model.AccountException] olarak fırlatılır / akışı sonlandırır. */
interface MessageRepository {
    /** Gerçek zamanlı gelen kutusu (en yeni önce). */
    fun inbox(uid: String): Flow<List<InboxMessage>>
    /** Gönderen ipuçları (Premium): kuralların kapısı; Premium değilse [HintsLoad.Locked]. Varsayılan: boş akış. */
    fun hints(uid: String): Flow<HintsLoad> = kotlinx.coroutines.flow.emptyFlow()
    suspend fun markRead(id: String)
    suspend fun setFavorite(id: String, value: Boolean)
    suspend fun setArchived(id: String, value: Boolean)
    suspend fun reply(id: String, text: String)
    suspend fun delete(id: String)
    suspend fun block(ownerUid: String, id: String)
    suspend fun unblock(ownerUid: String, id: String)
    suspend fun report(reporterUid: String, id: String, reason: ReportReason, note: String)
}
