package com.shadow.app.domain

import com.shadow.app.domain.games.CatalogDoc
import com.shadow.app.domain.games.GameAnswer
import com.shadow.app.domain.games.GameSession
import com.shadow.app.domain.games.PackLoad
import kotlinx.coroutines.flow.Flow

/**
 * Oyun Merkezi deposu. Erişim kontrolü firestore.rules'tadır (game_catalog herkese açık vitrin; games/{paket} yalnızca Premium;
 * oturum yazımı sahibe aittir). Misafir cevaplama Android'de YOKTUR (web bağlantısı üzerinden yapılır).
 */
interface GameRepository {
    suspend fun catalog(): List<CatalogDoc>
    suspend fun packQuestions(slug: String): PackLoad
    suspend fun createSession(uid: String, gameId: String, prompt: String?): GameSession
    fun sessions(uid: String): Flow<List<GameSession>>
    fun answers(sessionId: String): Flow<List<GameAnswer>>
    suspend fun closeSession(id: String)
    suspend fun deleteSession(id: String)
    suspend fun deleteAnswer(sessionId: String, answerId: String)
}
