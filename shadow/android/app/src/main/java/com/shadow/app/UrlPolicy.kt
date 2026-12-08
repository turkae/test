package com.shadow.app

import java.net.URI

/**
 * WebView'in hangi adresleri uygulama İÇİNDE açacağını belirler. Yalnızca SHADOW'un kendi adresi (https) uygulama içinde kalır;
 * diğer her bağlantı (WhatsApp, Instagram, tarayıcı...) sistemde açılır. Bu sayede JavaScript köprüsü yalnızca güvenilir sayfaya sunulur.
 */
object UrlPolicy {
    /** Kullanıcı sitesi + (isteğe bağlı) yerel çevrimdışı sayfa. */
    fun isInternal(url: String?, baseUrl: String): Boolean {
        if (url.isNullOrBlank()) return false
        if (url == OFFLINE_URL) return true
        return try {
            val u = URI(url.trim()); val b = URI(baseUrl.trim())
            u.scheme.equals("https", ignoreCase = true) && (u.host.equals(b.host, ignoreCase = true) || u.host.equals(adminHost(b.host), ignoreCase = true))
        } catch (_: Exception) { false }
    }

    /**
     * Süper Admin sitesi (shadow-admin-<id>.web.app) kullanıcı sitesinin (shadow-<id>.web.app) kardeşidir;
     * admin hesabı uygulama içinden Komuta Merkezi'ne geçebilsin diye uygulama İÇİNDE açılır. Başka hiçbir ek ana makine yoktur.
     */
    private fun adminHost(host: String?): String? {
        val m = Regex("^shadow-(?!admin-)([a-z0-9-]+)\\.web\\.app$", RegexOption.IGNORE_CASE).find(host ?: return null) ?: return null
        return "shadow-admin-" + m.groupValues[1] + ".web.app"
    }

    /** Köprüye güvenilir yalnızca kendi sitemiz ve çevrimdışı sayfa. */
    fun isTrustedForBridge(url: String?, baseUrl: String): Boolean = isInternal(url, baseUrl)

    const val OFFLINE_URL = "file:///android_asset/offline.html"

    /** Paylaşılacak bağlantı yalnızca kendi sitemizin https adresi olabilir (köprü kötüye kullanımını önler). */
    fun isShareableLink(url: String?, baseUrl: String): Boolean = url != null && url.length <= 300 && isInternal(url, baseUrl) && url != OFFLINE_URL
}
