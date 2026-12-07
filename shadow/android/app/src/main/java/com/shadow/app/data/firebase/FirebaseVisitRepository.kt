package com.shadow.app.data.firebase

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.firestore.FirebaseFirestore
import com.shadow.app.domain.VisitRepository
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.model.VisitLoad
import com.shadow.app.domain.model.VisitRecord
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.tasks.await
import javax.inject.Inject
import javax.inject.Singleton

const val VISITS_LIMIT = 2000L

/** Web ile AYNI belge şekli (shadow/web/src/shared/analytics/visitService.ts). Android ziyaret KAYDI YAZMAZ (ziyaretler web bağlantısından gelir). */
@Singleton
class FirebaseVisitRepository @Inject constructor(
    @ApplicationContext private val context: Context,
) : VisitRepository {

    private fun db(): FirebaseFirestore {
        if (FirebaseApp.getApps(context).isEmpty()) throw AccountException(AccountErrorCode.NOT_CONFIGURED)
        return FirebaseFirestore.getInstance()
    }

    private fun query(uid: String) = db().collection("visits").whereEqualTo("profileUid", uid).limit(VISITS_LIMIT)

    override suspend fun load(uid: String): VisitLoad {
        val snap = try { query(uid).get().await() } catch (e: Exception) {
            val mapped = mapFirebaseError(e)
            if (mapped.code == AccountErrorCode.PERMISSION) return VisitLoad.Locked
            throw mapped
        }
        val rows = snap.documents.map { d ->
            VisitRecord(
                visitorSession = d.getString("visitorSession").orEmpty(), dayKey = d.getLong("dayKey")?.toInt() ?: 0,
                count = d.getLong("count")?.toInt() ?: 1, deviceCat = d.getString("deviceCat") ?: "other",
                osCat = d.getString("osCat") ?: "other", browserCat = d.getString("browserCat") ?: "other", source = d.getString("source") ?: "other",
            )
        }
        return VisitLoad.Ok(rows, truncated = snap.size() >= VISITS_LIMIT)
    }

    override suspend fun clear(uid: String): Int {
        val snap = try { query(uid).get().await() } catch (e: Exception) { throw mapFirebaseError(e) }
        var n = 0
        snap.documents.chunked(400).forEach { part ->
            val batch = db().batch()
            part.forEach { batch.delete(it.reference) }
            try { batch.commit().await() } catch (e: Exception) { throw mapFirebaseError(e) }
            n += part.size
        }
        return n
    }
}
