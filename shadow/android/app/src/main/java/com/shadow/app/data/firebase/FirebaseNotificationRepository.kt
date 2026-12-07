package com.shadow.app.data.firebase

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.firestore.FirebaseFirestore
import com.shadow.app.domain.NotificationRepository
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.model.AppNotification
import com.shadow.app.domain.model.NotificationType
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class FirebaseNotificationRepository @Inject constructor(
    @ApplicationContext private val context: Context,
) : NotificationRepository {
    private fun db(): FirebaseFirestore {
        if (FirebaseApp.getApps(context).isEmpty()) throw AccountException(AccountErrorCode.NOT_CONFIGURED)
        return FirebaseFirestore.getInstance()
    }

    override fun notifications(uid: String): Flow<List<AppNotification>> = callbackFlow {
        val reg = db().collection("notifications").whereEqualTo("uid", uid).addSnapshotListener { s, err ->
            if (err != null) { close(mapFirebaseError(err)); return@addSnapshotListener }
            val list = s?.documents.orEmpty().map { d ->
                AppNotification(
                    d.id, NotificationType.parse(d.getString("type")), d.getString("title").orEmpty(), d.getString("body").orEmpty(),
                    d.getBoolean("read") == true, d.getTimestamp("createdAt")?.toDate()?.time,
                )
            }.sortedByDescending { it.createdAtMillis ?: Long.MAX_VALUE }
            trySend(list)
        }
        awaitClose { reg.remove() }
    }

    override suspend fun markRead(id: String) {
        try { db().collection("notifications").document(id).update("read", true).await() } catch (e: Exception) { throw mapFirebaseError(e) }
    }

    override suspend fun delete(id: String) {
        try { db().collection("notifications").document(id).delete().await() } catch (e: Exception) { throw mapFirebaseError(e) }
    }
}
