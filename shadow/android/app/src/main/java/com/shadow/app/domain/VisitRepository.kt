package com.shadow.app.domain

import com.shadow.app.domain.model.VisitLoad

/** Profil sahibinin kendi ziyaret kayıtları. Premium kapısı firestore.rules'tadır (istemci atlayamaz). */
interface VisitRepository {
    /** Premium değilse [VisitLoad.Locked]; diğer hatalar [com.shadow.app.domain.model.AccountException] olarak fırlar. */
    suspend fun load(uid: String): VisitLoad
    /** Veri minimizasyonu: sahibinin kendi profiline ait tüm ziyaret kayıtlarını siler; silinen sayıyı döndürür. */
    suspend fun clear(uid: String): Int
}
