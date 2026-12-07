package com.shadow.app.data.firebase

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.DocumentSnapshot.ServerTimestampBehavior
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.shadow.app.domain.MessageRepository
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.model.HintsLoad
import com.shadow.app.domain.model.InboxMessage
import com.shadow.app.domain.model.SenderHint
import com.shadow.app.domain.model.Reply
import com.shadow.app.domain.model.ReportReason
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.tasks.await
import javax.inject.Inject
import javax.inject.Singleton

const val INBOX_LIMIT = 200L

/**
 * Web ile AYNI Firestore belge şekilleri (shadow/web/src/shared/messages/messageService.ts).
 * Güvenlik sınırı firestore.rules'tır. `senderSession` bu dosyanın dışına ÇIKMAZ.
 */
@Singleton
class FirebaseMessageRepository @Inject constructor(
    @ApplicationContext private val context: Context,
) : MessageRepository {

    private fun db(): FirebaseFirestore {
        if (FirebaseApp.getApps(context).isEmpty()) throw AccountException(AccountErrorCode.NOT_CONFIGURED)
        return FirebaseFirestore.getInstance()
    }

    private class Raw(val id: String, val body: String, val questionId: String?, val createdAt: Long?, val favorite: Boolean,
                      val archived: Boolean, val read: Boolean, val reply: Reply?, val modStatus: String, val senderSession: String)

    @Suppress("UNCHECKED_CAST")
    private fun toRaw(d: DocumentSnapshot): Raw {
        val reply = (d.get("reply", ServerTimestampBehavior.ESTIMATE) as? Map<String, Any?>)?.let {
            Reply(text = it["text"] as? String ?: "", atMillis = (it["at"] as? Timestamp)?.toDate()?.time)
        }
        return Raw(
            id = d.id, body = d.getString("body").orEmpty(), questionId = d.getString("questionId"),
            createdAt = d.getTimestamp("createdAt", ServerTimestampBehavior.ESTIMATE)?.toDate()?.time,
            favorite = d.getBoolean("favorite") == true, archived = d.getBoolean("archived") == true,
            read = d.get("readAt", ServerTimestampBehavior.ESTIMATE) != null, reply = reply,
            modStatus = d.getString("modStatus") ?: "ok", senderSession = d.getString("senderSession").orEmpty(),
        )
    }

    override fun inbox(uid: String): Flow<List<InboxMessage>> {
        val d = db()
        val messages: Flow<List<Raw>> = callbackFlow {
            val reg = d.collection("messages").whereEqualTo("recipientUid", uid)
                .orderBy("createdAt", Query.Direction.DESCENDING).limit(INBOX_LIMIT)
                .addSnapshotListener { snap, e ->
                    if (e != null) { close(mapFirebaseError(e)); return@addSnapshotListener }
                    if (snap != null) trySend(snap.documents.map { toRaw(it) })
                }
            awaitClose { reg.remove() }
        }
        val blocked: Flow<Set<String>> = callbackFlow {
            val reg = d.collection("blocked_users").whereEqualTo("ownerUid", uid)
                .addSnapshotListener { snap, e ->
                    if (e != null) { close(mapFirebaseError(e)); return@addSnapshotListener }
                    if (snap != null) trySend(snap.documents.mapNotNull { it.getString("blockedSession") }.toSet())
                }
            awaitClose { reg.remove() }
        }
        return combine(messages, blocked) { raws, bl ->
            raws.map {
                InboxMessage(
                    id = it.id, body = it.body, questionId = it.questionId, createdAtMillis = it.createdAt, favorite = it.favorite,
                    archived = it.archived, read = it.read, reply = it.reply, modStatus = it.modStatus, senderBlocked = it.senderSession in bl,
                )
            }
        }
    }

    /** Premium değilse kurallar sorguyu reddeder → Locked. Yalnızca kaba kategoriler kopyalanır; senderSession/recipientUid kopyalanmaz. */
    override fun hints(uid: String): Flow<HintsLoad> = callbackFlow {
        val reg = db().collection("message_hints").whereEqualTo("recipientUid", uid).limit(INBOX_LIMIT)
            .addSnapshotListener { snap, e ->
                if (e != null) {
                    if (mapFirebaseError(e).code == AccountErrorCode.PERMISSION) { trySend(HintsLoad.Locked) } else { close(mapFirebaseError(e)) }
                    return@addSnapshotListener
                }
                if (snap != null) trySend(HintsLoad.Data(snap.documents.associate { d ->
                    d.id to SenderHint(
                        messageId = d.id, deviceCat = d.getString("deviceCat") ?: "other", osCat = d.getString("osCat") ?: "other",
                        browserCat = d.getString("browserCat") ?: "other", screenCat = d.getString("screenCat") ?: "medium",
                        source = d.getString("source") ?: "other",
                        sentAtMillis = d.getTimestamp("sentAt", ServerTimestampBehavior.ESTIMATE)?.toDate()?.time,
                    )
                }))
            }
        awaitClose { reg.remove() }
    }

    private fun ref(id: String) = db().collection("messages").document(id)

    private suspend fun update(id: String, vararg pairs: Pair<String, Any?>) {
        try { ref(id).update(mapOf(*pairs)).await() } catch (e: Exception) { throw mapFirebaseError(e) }
    }

    /** Okundu işareti yalnızca bir kez yazılabilir (kural: readAt yoksa ve == request.time). */
    override suspend fun markRead(id: String) = update(id, "readAt" to FieldValue.serverTimestamp())
    override suspend fun setFavorite(id: String, value: Boolean) = update(id, "favorite" to value)
    override suspend fun setArchived(id: String, value: Boolean) = update(id, "archived" to value)
    override suspend fun reply(id: String, text: String) =
        update(id, "reply" to mapOf("text" to text, "at" to FieldValue.serverTimestamp()))

    /** Önce ipucu belgesi (Premium değilse okunamaz ama silinebilir; hata yutulur), sonra mesaj. Gönderen silemez. */
    override suspend fun delete(id: String) {
        try { db().collection("message_hints").document(id).delete().await() } catch (ignored: Exception) { /* mesaj silmeyi engellemez */ }
        try { ref(id).delete().await() } catch (e: Exception) { throw mapFirebaseError(e) }
    }

    private suspend fun senderOf(id: String): String {
        val snap = try { ref(id).get().await() } catch (e: Exception) { throw mapFirebaseError(e) }
        if (!snap.exists()) throw AccountException(AccountErrorCode.MESSAGE_NOT_FOUND)
        return snap.getString("senderSession") ?: throw AccountException(AccountErrorCode.MESSAGE_NOT_FOUND)
    }

    override suspend fun block(ownerUid: String, id: String) {
        val session = senderOf(id)
        try {
            db().collection("blocked_users").document("${ownerUid}_$session").set(
                mapOf("ownerUid" to ownerUid, "blockedSession" to session, "messageId" to id, "createdAt" to FieldValue.serverTimestamp()),
            ).await()
        } catch (e: Exception) { throw mapFirebaseError(e) }
    }

    override suspend fun unblock(ownerUid: String, id: String) {
        val session = senderOf(id)
        try { db().collection("blocked_users").document("${ownerUid}_$session").delete().await() } catch (e: Exception) { throw mapFirebaseError(e) }
    }

    /** Delil kopyası (gövde + gönderen oturumu) yalnızca yönetici okur. Mesaj başına tek rapor: ikincisi kurallarca reddedilir. */
    override suspend fun report(reporterUid: String, id: String, reason: ReportReason, note: String) {
        val snap = try { ref(id).get().await() } catch (e: Exception) { throw mapFirebaseError(e) }
        if (!snap.exists()) throw AccountException(AccountErrorCode.MESSAGE_NOT_FOUND)
        try {
            db().collection("message_reports").document("${reporterUid}_$id").set(
                mapOf(
                    "reporterUid" to reporterUid, "messageId" to id, "reason" to reason.wire, "note" to note,
                    "bodySnapshot" to snap.getString("body").orEmpty(), "senderSession" to snap.getString("senderSession").orEmpty(),
                    "status" to "open", "createdAt" to FieldValue.serverTimestamp(),
                ),
            ).await()
        } catch (e: Exception) {
            val err = mapFirebaseError(e)
            throw if (err.code == AccountErrorCode.PERMISSION) AccountException(AccountErrorCode.ALREADY_REPORTED, e) else err
        }
    }
}
