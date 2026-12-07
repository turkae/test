package com.shadow.app.domain.links

import com.shadow.app.domain.Validators
import java.net.URI

/**
 * SHADOW bağlantılarını (profil / oyun) güvenle çözer. Misafir cevaplama Android'de YOKTUR: anonim oturum tek, denetlenmiş yolda
 * (web) açılır. Bu nesne yalnızca KENDİ sitemizin bağlantılarını kabul eder ve tarayıcıya verilecek adresi TEMELDEN yeniden kurar
 * (kullanıcının girdiği sorgu/parça/ana makine asla aktarılmaz → açık yönlendirme / kimlik avı yüzeyi yok).
 */
sealed interface SharedLink {
    data class Profile(val username: String) : SharedLink
    data class Game(val sessionId: String) : SharedLink
}

object SharedLinks {
    private const val MAX_INPUT = 300
    private val GAME_ID = Regex("^[a-z0-9]{10,40}$")

    fun parse(input: String, baseUrl: String): SharedLink? {
        if (baseUrl.isBlank()) return null // PUBLIC_BASE_URL yapılandırılmamış: bozuk bağlantı üretme/kabul etme
        val raw = input.trim()
        if (raw.isEmpty() || raw.length > MAX_INPUT || raw.any { it.isWhitespace() || it.isISOControl() }) return null
        val path: List<String> = if (raw.contains("://")) {
            val uri = try { URI(raw) } catch (e: Exception) { return null }
            val base = try { URI(baseUrl) } catch (e: Exception) { return null }
            if (uri.scheme?.lowercase() !in setOf("http", "https")) return null
            if (uri.host == null || !uri.host.equals(base.host, ignoreCase = true) || uri.port != base.port) return null
            if (uri.userInfo != null) return null
            uri.path.orEmpty().split('/').filter { it.isNotEmpty() }
        } else {
            raw.removePrefix("@").split('/').filter { it.isNotEmpty() }
        }
        return when {
            path.size == 2 && path[0] == "u" -> path[1].lowercase().takeIf { Validators.usernameError(it) == null }?.let { SharedLink.Profile(it) }
            path.size == 2 && path[0] == "g" -> path[1].takeIf { GAME_ID.matches(it) }?.let { SharedLink.Game(it) }
            path.size == 1 -> path[0].lowercase().takeIf { Validators.usernameError(it) == null }?.let { SharedLink.Profile(it) }
            else -> null
        }
    }

    fun url(link: SharedLink, baseUrl: String): String {
        val b = baseUrl.trimEnd('/')
        return when (link) { is SharedLink.Profile -> "$b/u/${link.username}"; is SharedLink.Game -> "$b/g/${link.sessionId}" }
    }
}
