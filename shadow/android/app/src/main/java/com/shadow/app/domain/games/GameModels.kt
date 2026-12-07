package com.shadow.app.domain.games

data class GameSession(val id: String, val gameId: String, val prompt: String?, val open: Boolean, val createdAtMillis: Long?)

/** Cevap görünümü: konuk kimliği/UID'si bilinçli olarak YOKTUR. */
data class GameAnswer(val id: String, val text: String, val choice: String?, val createdAtMillis: Long?)

sealed interface PackLoad {
    data class Questions(val items: List<String>) : PackLoad
    /** Premium değil (kurallar okumayı reddetti) veya paket yok. */
    data object Locked : PackLoad
}
