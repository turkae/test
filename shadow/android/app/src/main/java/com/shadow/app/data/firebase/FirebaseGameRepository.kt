package com.shadow.app.data.firebase

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.Timestamp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.shadow.app.domain.GameRepository
import com.shadow.app.domain.games.Bilingual
import com.shadow.app.domain.games.CatalogDoc
import com.shadow.app.domain.games.GameAnswer
import com.shadow.app.domain.games.GameSession
import com.shadow.app.domain.games.PackLoad
import com.shadow.app.domain.games.ShowcaseKind
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.security.SecureRandom
import javax.inject.Inject
import javax.inject.Singleton

/** Web `shared/games/gameService.ts` ile AYNI belge şekli. */
@Singleton
class FirebaseGameRepository @Inject constructor(
    @ApplicationContext private val context: Context,
) : GameRepository {
    private val rng = SecureRandom()

    private fun db(): FirebaseFirestore {
        if (FirebaseApp.getApps(context).isEmpty()) throw AccountException(AccountErrorCode.NOT_CONFIGURED)
        return FirebaseFirestore.getInstance()
    }

    private fun millis(t: Timestamp?) = t?.toDate()?.time

    override suspend fun catalog(): List<CatalogDoc> {
        val snap = try { db().collection("game_catalog").whereEqualTo("enabled", true).get().await() } catch (e: Exception) { throw mapFirebaseError(e) }
        return snap.documents.map { d ->
            CatalogDoc(
                slug = d.id, kind = if (d.getString("kind") == "pack") ShowcaseKind.PACK else ShowcaseKind.GAME,
                title = Bilingual(d.getString("titleTr").orEmpty(), d.getString("titleEn").orEmpty()),
                desc = Bilingual(d.getString("descTr").orEmpty(), d.getString("descEn").orEmpty()),
                premiumTier = d.getString("tier") == "premium", enabled = d.getBoolean("enabled") == true, order = d.getLong("order")?.toInt() ?: 99,
            )
        }
    }

    override suspend fun packQuestions(slug: String): PackLoad {
        val d = try { db().collection("games").document(slug).get().await() } catch (e: Exception) {
            val m = mapFirebaseError(e)
            if (m.code == AccountErrorCode.PERMISSION) return PackLoad.Locked
            throw m
        }
        @Suppress("UNCHECKED_CAST")
        val q = (d.get("questions") as? List<*>)?.filterIsInstance<String>().orEmpty()
        return if (q.isEmpty()) PackLoad.Locked else PackLoad.Questions(q)
    }

    private fun newId(): String {
        val chars = "abcdefghijklmnopqrstuvwxyz0123456789"
        return buildString { repeat(20) { append(chars[rng.nextInt(chars.length)]) } }
    }

    override suspend fun createSession(uid: String, gameId: String, prompt: String?): GameSession {
        val id = newId()
        val data = mutableMapOf<String, Any>("ownerUid" to uid, "gameId" to gameId, "status" to "open", "createdAt" to FieldValue.serverTimestamp())
        if (prompt != null) data["prompt"] = prompt
        try { db().collection("game_sessions").document(id).set(data).await() } catch (e: Exception) {
            val m = mapFirebaseError(e)
            throw if (m.code == AccountErrorCode.PERMISSION) AccountException(AccountErrorCode.PREMIUM_REQUIRED, e) else m
        }
        return GameSession(id, gameId, prompt, true, System.currentTimeMillis())
    }

    override fun sessions(uid: String): Flow<List<GameSession>> = callbackFlow {
        val reg = db().collection("game_sessions").whereEqualTo("ownerUid", uid).addSnapshotListener { s, err ->
            if (err != null) { close(mapFirebaseError(err)); return@addSnapshotListener }
            val list = s?.documents.orEmpty().map { d ->
                GameSession(d.id, d.getString("gameId").orEmpty(), d.getString("prompt"), d.getString("status") == "open", millis(d.getTimestamp("createdAt")))
            }.sortedByDescending { it.createdAtMillis ?: Long.MAX_VALUE }
            trySend(list)
        }
        awaitClose { reg.remove() }
    }

    override fun answers(sessionId: String): Flow<List<GameAnswer>> = callbackFlow {
        val reg = db().collection("game_sessions").document(sessionId).collection("answers").addSnapshotListener { s, err ->
            if (err != null) { close(mapFirebaseError(err)); return@addSnapshotListener }
            val list = s?.documents.orEmpty().map { d ->
                GameAnswer(d.id, d.getString("text").orEmpty(), d.getString("choice"), millis(d.getTimestamp("createdAt")))
            }.sortedByDescending { it.createdAtMillis ?: Long.MAX_VALUE }
            trySend(list)
        }
        awaitClose { reg.remove() }
    }

    override suspend fun closeSession(id: String) {
        try { db().collection("game_sessions").document(id).update("status", "closed").await() } catch (e: Exception) { throw mapFirebaseError(e) }
    }

    override suspend fun deleteSession(id: String) {
        try {
            val a = db().collection("game_sessions").document(id).collection("answers").get().await()
            a.documents.forEach { it.reference.delete().await() }
            db().collection("game_sessions").document(id).delete().await()
        } catch (e: Exception) { throw mapFirebaseError(e) }
    }

    override suspend fun deleteAnswer(sessionId: String, answerId: String) {
        try { db().collection("game_sessions").document(sessionId).collection("answers").document(answerId).delete().await() } catch (e: Exception) { throw mapFirebaseError(e) }
    }
}
